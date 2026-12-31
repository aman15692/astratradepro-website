import crypto from "node:crypto";
import { Buffer } from "node:buffer";

export const EMAIL_DIRECTORY = {
  activation: "activation@astratradepro.in",
  support: "support@astratradepro.in",
  billing: "billing@astratradepro.in",
  contact: "contact@astratradepro.in",
  admin: "admin@astratradepro.in"
};

export function jsonResp(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, x-admin-secret",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      ...extraHeaders
    }
  });
}

export function getIstDateYyyymmdd(offsetDays = 0) {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000 + Number(offsetDays || 0) * 86400 * 1000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function formatYyyymmddToIso(yyyymmdd) {
  const s = String(yyyymmdd || "").trim();
  if (!/^\d{8}$/.test(s)) return "";
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

export function extractSignupTrialConfig(configRow) {
  const def = {
    enabled: false,
    tier: "ENTERPRISE",
    days: 15,
    send_email: true,
    badge: "15 DAYS FREE ENTERPRISE TRIAL",
    headline: "Sign up free with Email OTP and unlock 15 Days of Enterprise Desk automatically — no card required."
  };
  if (!configRow || typeof configRow !== "object") return def;
  const raw =
    (configRow.signup_trial && typeof configRow.signup_trial === "object" ? configRow.signup_trial : null) ||
    (configRow.sale_banner && typeof configRow.sale_banner === "object" && configRow.sale_banner.signup_trial && typeof configRow.sale_banner.signup_trial === "object"
      ? configRow.sale_banner.signup_trial
      : null);
  if (!raw) return def;
  const daysNum = Math.max(1, Math.min(365, Math.round(Number(raw.days || 15) || 15)));
  const tierVal = String(raw.tier || "ENTERPRISE").trim().toUpperCase();
  const safeTier = tierVal === "PRO" ? "PRO" : "ENTERPRISE";
  return {
    enabled: Boolean(raw.enabled),
    tier: safeTier,
    days: daysNum,
    send_email: raw.send_email !== false,
    badge: String(raw.badge || `${daysNum} DAYS FREE ${safeTier === "PRO" ? "PRO TRADER" : "ENTERPRISE"} TRIAL`).trim().slice(0, 80),
    headline: String(
      raw.headline ||
      `Sign up free with Email OTP and unlock ${daysNum} Days of ${safeTier === "PRO" ? "Pro Trader" : "Enterprise Desk"} automatically — no card required.`
    ).trim().slice(0, 220)
  };
}

export function generateLicenseKey(env, email, tier, expiresYyyymmdd = "") {
  const salt = env.LICENSE_SECRET_SALT;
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

export function verifyLicenseCrypto(env, key, email) {
  const lk = String(key || "").trim().toUpperCase();
  const em = String(email || "").trim().toLowerCase();
  if (!lk || !em) return { valid: false, tier: "STARTER", error: "Email and license key are required." };

  const mExp = lk.match(/^ATRD-(PRO|ENT)-(\d{8})-[0-9A-F]{4}-[0-9A-F]{4}$/);
  if (mExp) {
    const tier = mExp[1] === "PRO" ? "PRO" : "ENTERPRISE";
    const expStr = mExp[2];
    const expected = generateLicenseKey(env, em, tier, expStr);
    if (lk.length === expected.length && crypto.timingSafeEqual(Buffer.from(lk), Buffer.from(expected))) {
      const nowIst = getIstDateYyyymmdd(0);
      const fmt = formatYyyymmddToIso(expStr);
      if (nowIst > expStr) return { valid: false, expired: true, tier: "STARTER", error: `License key expired on ${fmt}.` };
      return { valid: true, tier, expires: fmt };
    }
    return { valid: false, tier: "STARTER", error: "Invalid license key for this email." };
  }

  for (const tier of ["ENTERPRISE", "PRO"]) {
    const expected = generateLicenseKey(env, em, tier);
    if (lk.length === expected.length && crypto.timingSafeEqual(Buffer.from(lk), Buffer.from(expected))) {
      return { valid: true, tier, expires: "" };
    }
  }
  return { valid: false, tier: "STARTER", error: "Invalid license key for this email." };
}

export async function supaFetch(env, path, options = {}) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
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

export function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendTransactionalEmail(
  env,
  { toEmail, toName = "", fromName = "AstraTrade Pro", fromAddr = EMAIL_DIRECTORY.activation, replyTo = EMAIL_DIRECTORY.support, subject, html }
) {
  const senderAddr = fromAddr || EMAIL_DIRECTORY.activation;

  if (env.RESEND_API_KEY) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Authorization": `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `${fromName} <${senderAddr}>`,
          to: [toEmail],
          reply_to: replyTo,
          subject,
          html
        })
      });
      const rawTxt = await r.text();
      let parsed = null;
      try { parsed = rawTxt ? JSON.parse(rawTxt) : null; } catch { parsed = null; }
      if (r.ok) {
        return { sent: true, provider: "resend", status: r.status, id: parsed?.id || "" };
      }
      const errMsg = parsed?.message || parsed?.error?.message || rawTxt || `Resend HTTP ${r.status}`;
      return { sent: false, provider: "resend", status: r.status, error: String(errMsg).slice(0, 260) };
    } catch (e) {
      return { sent: false, provider: "resend", status: 0, error: e?.message || "Network error contacting Resend" };
    }
  }

  if (env.BREVO_API_KEY) {
    try {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: fromName, email: senderAddr },
          to: [{ email: toEmail, name: toName || "User" }],
          replyTo: { email: replyTo, name: "AstraTrade Pro" },
          subject,
          htmlContent: html
        })
      });
      const rawTxt = await r.text();
      let parsed = null;
      try { parsed = rawTxt ? JSON.parse(rawTxt) : null; } catch { parsed = null; }
      if (r.ok) {
        return { sent: true, provider: "brevo", status: r.status, id: parsed?.messageId || "" };
      }
      const errMsg = parsed?.message || rawTxt || `Brevo HTTP ${r.status}`;
      return { sent: false, provider: "brevo", status: r.status, error: String(errMsg).slice(0, 260) };
    } catch (e) {
      return { sent: false, provider: "brevo", status: 0, error: e?.message || "Network error contacting Brevo" };
    }
  }

  return {
    sent: false,
    provider: "none",
    status: 0,
    error: "Set RESEND_API_KEY or BREVO_API_KEY in Cloudflare Workers Settings -> Variables and Secrets."
  };
}

export async function sendLicenseEmail(
  env,
  { toEmail, toName, tier, licenseKey, expires = "", paymentId = "", amountInr = 0, isTrial = false, trialDays = 0 }
) {
  const planName = tier === "ENTERPRISE" ? "Enterprise Desk" : "Pro Trader";
  const subject = isTrial
    ? `Your ${trialDays || 15}-Day Free AstraTrade Pro (${planName}) Trial Is Active!`
    : `Your AstraTrade Pro (${planName}) License Key`;
  const heading = isTrial
    ? `Your ${trialDays || 15}-Day Free ${planName} Trial Is Active`
    : `Welcome to AstraTrade Pro — ${planName}`;
  const introLine = isTrial
    ? `Your complimentary <b>${trialDays || 15}-day ${planName}</b> access has been activated automatically for <b>${escHtml(toEmail)}</b>. Sign in inside the Android app with the same Email OTP and it syncs automatically (your backup key is below):`
    : `Your <b>${planName}</b> license key is ready and bound to <b>${escHtml(toEmail)}</b>:`;
  const validityLine = expires
    ? `<p><b>Access Validity:</b> Active until <b>${escHtml(expires)}</b>${isTrial ? " (automatically switches to Free Starter Paper Mode after expiry — zero auto-charges)" : ""}</p>`
    : `<p><b>Access Validity:</b> One-Time Lifetime License (Zero Monthly Fees)</p>`;

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0e1629;color:#f8fafc;border-radius:14px;">
      <h2 style="color:#38bdf8;margin-top:0;">${heading}</h2>
      <p>Hi ${escHtml(toName || "Trader")},</p>
      <p>${introLine}</p>
      <div style="background:#050912;border:1.5px solid #10b981;border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:20px;font-weight:900;color:#10b981;letter-spacing:1.2px;margin:16px 0;">
        ${escHtml(licenseKey)}
      </div>
      ${validityLine}
      ${paymentId ? `<p style="font-size:12px;color:#94a3b8;">Razorpay Payment Reference: <b>${escHtml(paymentId)}</b>${amountInr ? ` (INR ${amountInr})` : ""}</p>` : ""}
      <h3 style="color:#fff;margin-bottom:6px;">How to Start on Android (30 Seconds)</h3>
      <ol style="color:#cbd5e1;line-height:1.6;">
        <li>Download &amp; install the latest APK from <a href="https://astratradepro.in" style="color:#38bdf8;">https://astratradepro.in</a></li>
        <li>Sign in inside the Android app with <b>${escHtml(toEmail)}</b> using 6-digit Email OTP</li>
        <li>Your ${planName} plan activates automatically — or paste the key above in <b>My Profile &amp; Plan</b></li>
      </ol>
      <p style="font-size:12.5px;color:#cbd5e1;">Need help setting up your broker? Read our step-by-step 9-broker guide at <a href="https://astratradepro.in/guide.html" style="color:#38bdf8;">astratradepro.in/guide.html</a>.</p>
      <p style="font-size:12px;color:#94a3b8;border-top:1px solid #1d2c4a;padding-top:12px;margin-top:18px;">
        Technical Support: <b>${EMAIL_DIRECTORY.support}</b> • Billing &amp; Receipts: <b>${EMAIL_DIRECTORY.billing}</b><br/>
        <i>Disclaimer: AstraTrade Pro is a self-directed software tool only — not a SEBI-registered investment adviser, research analyst, or stock broker.</i>
      </p>
    </div>`;

  const res = await sendTransactionalEmail(env, {
    toEmail,
    toName,
    fromName: "AstraTrade Pro Activation",
    replyTo: EMAIL_DIRECTORY.support,
    subject,
    html
  });

  if (paymentId) {
    await sendTransactionalEmail(env, {
      toEmail: EMAIL_DIRECTORY.billing,
      toName: "AstraTrade Billing",
      fromName: "AstraTrade Billing Bot",
      replyTo: toEmail,
      subject: `[PAID] ${planName} (INR ${amountInr}) — ${toEmail}`,
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;padding:18px;background:#0e1629;color:#f8fafc;border-radius:10px;">
        <h3 style="color:#10b981;margin-top:0;">New Paid Order Provisioned</h3>
        <p><b>Customer:</b> ${escHtml(toName)} (${escHtml(toEmail)})</p>
        <p><b>Plan:</b> ${planName} • <b>Amount:</b> INR ${amountInr}</p>
        <p><b>Payment ID:</b> ${escHtml(paymentId)}</p>
        <p><b>Key Issued:</b> <code>${escHtml(licenseKey)}</code>${expires ? ` (Expires ${escHtml(expires)})` : " (Lifetime)"}</p>
      </div>`
    }).catch(() => {});
  }

  return res;
}
