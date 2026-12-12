import crypto from "node:crypto";

export function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, x-admin-secret",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
    }
  });
}

export function generateLicenseKey(email, tier, expiresYyyymmdd = "") {
  const salt = process.env.LICENSE_SECRET_SALT;
  if (!salt) throw new Error("Server missing LICENSE_SECRET_SALT env var");
  const t = String(tier || "PRO").trim().toUpperCase();
  const em = String(email || "").trim().toLowerCase();
  const exp = String(expiresYyyymmdd || "").trim();
  const pref = t === "PRO" ? "PRO" : "ENT";
  if (exp) {
    if (!/^\d{8}$/.test(exp)) throw new Error("Invalid expiry date (expected YYYYMMDD)");
    const d = crypto.createHmac("sha256", salt).update(`${t}:${em}:${exp}`).digest("hex").slice(0, 8).toUpperCase();
    return `ATRD-${pref}-${exp}-${d.slice(0, 4)}-${d.slice(4, 8)}`;
  }
  const d = crypto.createHmac("sha256", salt).update(`${t}:${em}`).digest("hex").slice(0, 12).toUpperCase();
  return `ATRD-${pref}-${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}`;
}

export function verifyLicenseCrypto(key, email) {
  const lk = String(key || "").trim().toUpperCase();
  const em = String(email || "").trim().toLowerCase();
  if (!lk || !em) return { valid: false, tier: "STARTER", error: "Email and license key are required." };

  // Time-limited friend/test key: ATRD-(PRO|ENT)-YYYYMMDD-XXXX-XXXX
  const mExp = lk.match(/^ATRD-(PRO|ENT)-(\d{8})-[0-9A-F]{4}-[0-9A-F]{4}$/);
  if (mExp) {
    const tier = mExp[1] === "PRO" ? "PRO" : "ENTERPRISE";
    const expStr = mExp[2];
    const expected = generateLicenseKey(em, tier, expStr);
    if (lk.length === expected.length && crypto.timingSafeEqual(Buffer.from(lk), Buffer.from(expected))) {
      const nowIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
      const fmt = `${expStr.slice(0, 4)}-${expStr.slice(4, 6)}-${expStr.slice(6, 8)}`;
      if (nowIst > expStr) return { valid: false, expired: true, tier: "STARTER", error: `Test key expired on ${fmt}.` };
      return { valid: true, tier, expires: fmt };
    }
    return { valid: false, tier: "STARTER", error: "Invalid test license key for this email." };
  }

  // Permanent lifetime key: ATRD-(PRO|ENT)-XXXX-XXXX-XXXX
  for (const tier of ["ENTERPRISE", "PRO"]) {
    const expected = generateLicenseKey(em, tier);
    if (lk.length === expected.length && crypto.timingSafeEqual(Buffer.from(lk), Buffer.from(expected))) {
      return { valid: true, tier, expires: "" };
    }
  }
  return { valid: false, tier: "STARTER", error: "Invalid license key for this email." };
}

export async function supaFetch(path, options = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, unconfigured: true, data: null };
  const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...options,
    headers: {
      "apikey": key,
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

export async function sendLicenseEmail({ toEmail, toName, tier, licenseKey, expires = "", paymentId = "" }) {
  const planName = tier === "ENTERPRISE" ? "Enterprise Desk" : "Pro Trader";
  const fromEmail = process.env.SENDER_EMAIL || "activation@astratradepro.in";
  const fromName = "AstraTrade Pro Activation";
  const subject = `Your AstraTrade Pro (${planName}) License Key`;
  const validityLine = expires
    ? `<p><b>Access Validity:</b> Test Access active until <b>${expires}</b></p>`
    : `<p><b>Access Validity:</b> One-Time Lifetime License (Zero Monthly Fees)</p>`;
  const htmlContent = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0e1629;color:#f8fafc;border-radius:14px;">
      <h2 style="color:#38bdf8;margin-top:0;">Welcome to AstraTrade Pro — ${planName}</h2>
      <p>Hi ${toName || "Trader"},</p>
      <p>Your <b>${planName}</b> license key is ready and bound to <b>${toEmail}</b>:</p>
      <div style="background:#050912;border:1.5px solid #10b981;border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:20px;font-weight:900;color:#10b981;letter-spacing:1.2px;margin:16px 0;">
        ${licenseKey}
      </div>
      ${validityLine}
      ${paymentId ? `<p style="font-size:12px;color:#94a3b8;">Payment Reference: ${paymentId}</p>` : ""}
      <h3 style="color:#fff;margin-bottom:6px;">How to Activate on Android (30 Seconds)</h3>
      <ol style="color:#cbd5e1;line-height:1.6;">
        <li>Download &amp; install the latest APK from <a href="https://astratradepro.in" style="color:#38bdf8;">https://astratradepro.in</a></li>
        <li>Sign up or sign in using <b>${toEmail}</b></li>
        <li>Paste the license key above in the License Key box and tap <b>Activate</b></li>
      </ol>
      <p style="font-size:12px;color:#94a3b8;border-top:1px solid #1d2c4a;padding-top:12px;margin-top:18px;">
        Need help? Reply to <b>support@astratradepro.in</b>.<br/>
        <i>Disclaimer: AstraTrade Pro is a self-directed software tool only — not a SEBI-registered investment adviser, research analyst, or broker.</i>
      </p>
    </div>`;

  // Option A: Brevo Transactional Email API (300 free emails/day)
  if (process.env.BREVO_API_KEY) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: toEmail, name: toName || "Trader" }],
        replyTo: { email: "support@astratradepro.in", name: "AstraTrade Pro Support" },
        subject,
        htmlContent
      })
    });
    return { sent: r.ok, provider: "brevo", status: r.status };
  }

  // Option B: Resend API (100 free emails/day)
  if (process.env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [toEmail],
        reply_to: "support@astratradepro.in",
        subject,
        html: htmlContent
      })
    });
    return { sent: r.ok, provider: "resend", status: r.status };
  }
  return { sent: false, provider: "none", error: "Set BREVO_API_KEY or RESEND_API_KEY in Netlify env vars." };
}
