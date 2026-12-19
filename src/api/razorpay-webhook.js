import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import { generateLicenseKey, jsonResp, sendLicenseEmail, supaFetch } from "../_shared.js";

async function resolvePlanFromConfig(env, amountInr) {
  try {
    const r = await supaFetch(env, "app_config?id=eq.production&select=plans");
    if (r.ok && Array.isArray(r.data) && r.data.length > 0 && Array.isArray(r.data[0].plans)) {
      const paidPlans = r.data[0].plans
        .filter(p => ["PRO", "ENTERPRISE"].includes(String(p.tier || "").toUpperCase()))
        .sort((a, b) => Number(b.price_inr || 0) - Number(a.price_inr || 0));

      // Exact or ±10 INR tolerance match against live Supabase price
      for (const p of paidPlans) {
        const pInr = Number(p.price_inr || 0);
        if (pInr > 0 && Math.abs(amountInr - pInr) <= 10) {
          return {
            tier: String(p.tier).toUpperCase(),
            durationDays: p.duration_days === null || p.duration_days === undefined ? "lifetime" : String(p.duration_days)
          };
        }
      }
      // Fallback: match highest paid plan <= amountInr
      for (const p of paidPlans) {
        const pInr = Number(p.price_inr || 0);
        if (pInr > 0 && amountInr >= pInr) {
          return {
            tier: String(p.tier).toUpperCase(),
            durationDays: p.duration_days === null || p.duration_days === undefined ? "lifetime" : String(p.duration_days)
          };
        }
      }
    }
  } catch {}
  return null;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return jsonResp({ error: "RAZORPAY_WEBHOOK_SECRET not configured" }, 500);

  const rawBody = await request.text();
  const sig = request.headers.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return jsonResp({ error: "Invalid Razorpay signature" }, 401);
  }

  let payload;
  try { payload = JSON.parse(rawBody); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }

  const event = payload.event || "";
  if (event !== "payment.captured" && event !== "order.paid") {
    return jsonResp({ ok: true, ignored_event: event });
  }

  const p = payload?.payload?.payment?.entity || {};
  const notes = p.notes || {};
  const paymentId = String(p.id || "");
  const email = String(p.email || notes.email || "").trim().toLowerCase();
  const name = String(notes.full_name || notes.name || (email.includes("@") ? email.split("@")[0] : "Trader")).trim();
  const phone = String(p.contact || "").trim();
  const amountPaise = Number(p.amount || 0);
  const amountInr = Math.round(amountPaise / 100);

  if (!email || !email.includes("@")) {
    return jsonResp({ ok: false, error: "Payment missing buyer email" }, 400);
  }

  if (paymentId) {
    const dup = await supaFetch(env, `users?razorpay_payment_id=eq.${encodeURIComponent(paymentId)}&select=id,email,license_key`);
    if (dup.ok && Array.isArray(dup.data) && dup.data.length > 0) {
      return jsonResp({ ok: true, duplicate: true, paymentId });
    }
  }

  const noteTier = String(notes.plan_tier || "").trim().toUpperCase();
  const noteDur = notes.duration_days !== undefined && notes.duration_days !== null ? String(notes.duration_days).trim().toLowerCase() : "";

  let tier = (noteTier === "ENTERPRISE" || noteTier === "PRO") ? noteTier : "";
  let durationRaw = noteDur;

  if (!tier || !durationRaw) {
    const matched = await resolvePlanFromConfig(env, amountInr);
    if (matched) {
      if (!tier) tier = matched.tier;
      if (!durationRaw) durationRaw = matched.durationDays;
    }
  }

  if (!tier || tier === "STARTER") {
    return jsonResp({ ok: true, skipped_unmatched_amount: amountInr });
  }

  let expiresYyyymmdd = "";
  let expiresIso = null;
  if (durationRaw && durationRaw !== "lifetime" && !Number.isNaN(Number(durationRaw))) {
    const days = Math.max(1, Math.min(3650, Number(durationRaw)));
    const istDate = new Date(Date.now() + days * 86400 * 1000 + 5.5 * 3600 * 1000);
    const y = istDate.getUTCFullYear();
    const m = String(istDate.getUTCMonth() + 1).padStart(2, "0");
    const d = String(istDate.getUTCDate()).padStart(2, "0");
    expiresYyyymmdd = `${y}${m}${d}`;
    expiresIso = `${y}-${m}-${d}`;
  }

  const licenseKey = generateLicenseKey(env, email, tier, expiresYyyymmdd);

  await supaFetch(env, "users?on_conflict=email", {
    method: "POST",
    headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      email,
      name,
      phone,
      tier,
      license_key: licenseKey,
      amount_inr: amountInr,
      razorpay_payment_id: paymentId,
      status: "active",
      expires_at: expiresIso,
      source: "RAZORPAY_WEBHOOK",
      updated_at: new Date().toISOString()
    })
  });

  const mailRes = await sendLicenseEmail(env, {
    toEmail: email,
    toName: name,
    tier,
    licenseKey,
    expires: expiresIso || "",
    paymentId,
    amountInr
  });

  return jsonResp({ ok: true, email, tier, expires: expiresIso || "lifetime", paymentId, email_sent: mailRes.sent, provider: mailRes.provider });
}
