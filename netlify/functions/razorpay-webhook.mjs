import crypto from "node:crypto";
import { generateLicenseKey, jsonResp, sendLicenseEmail, supaFetch } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return jsonResp({ error: "RAZORPAY_WEBHOOK_SECRET not configured" }, 500);

  // CRITICAL: Read raw body BEFORE parsing JSON to verify Razorpay HMAC-SHA256 signature
  const rawBody = await req.text();
  const sig = req.headers.get("x-razorpay-signature") || "";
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
  const paymentId = String(p.id || "");
  const email = String(p.email || p.notes?.email || "").trim().toLowerCase();
  const name = String(p.notes?.full_name || p.notes?.name || (email.includes("@") ? email.split("@")[0] : "Trader")).trim();
  const phone = String(p.contact || "").trim();
  const amountPaise = Number(p.amount || 0);
  const amountInr = Math.round(amountPaise / 100);

  if (!email || !email.includes("@")) {
    return jsonResp({ ok: false, error: "Payment missing buyer email" }, 400);
  }

  // Deduplicate webhook retries by paymentId
  if (paymentId) {
    const dup = await supaFetch(`users?razorpay_payment_id=eq.${encodeURIComponent(paymentId)}&select=id,email,license_key`);
    if (dup.ok && Array.isArray(dup.data) && dup.data.length > 0) {
      return jsonResp({ ok: true, duplicate: true, paymentId });
    }
  }

  const tier = amountInr >= 3500 ? "ENTERPRISE" : (amountInr >= 1000 ? "PRO" : "STARTER");
  if (tier === "STARTER") return jsonResp({ ok: true, skipped_low_amount: amountInr });

  const licenseKey = generateLicenseKey(email, tier);

  // Upsert buyer into Supabase users table
  await supaFetch("users?on_conflict=email", {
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
      expires_at: null,
      source: "RAZORPAY_WEBHOOK",
      updated_at: new Date().toISOString()
    })
  });

  // Immediately send activation email via Brevo or Resend
  const mailRes = await sendLicenseEmail({ toEmail: email, toName: name, tier, licenseKey, paymentId });

  return jsonResp({ ok: true, email, tier, paymentId, email_sent: mailRes.sent, provider: mailRes.provider });
};

export const config = { path: "/api/razorpay-webhook" };
