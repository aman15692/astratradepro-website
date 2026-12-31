import crypto from "node:crypto";
import { EMAIL_DIRECTORY, escHtml, jsonResp, sendTransactionalEmail, supaFetch } from "../_shared.js";

function hashOtp(env, email, otp, salt) {
  const pepper = String(env.LICENSE_SECRET_SALT || "ATRD_OTP_PEPPER_V1");
  return crypto
    .createHmac("sha256", `${salt}:${pepper}`)
    .update(`${email}:${otp}`)
    .digest("hex");
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  if (request.method !== "POST") return jsonResp({ ok: false, error: "Method not allowed" }, 405);

  let body;
  try { body = await request.json(); } catch { return jsonResp({ ok: false, error: "Invalid JSON" }, 400); }

  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim().slice(0, 64);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResp({ ok: false, error: "Please enter a valid email address." }, 400);
  }

  // Cooldown check (30 seconds between OTP requests per email)
  const existingOtp = await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}&select=created_at`);
  if (existingOtp.unconfigured) {
    return jsonResp({ ok: false, error: "Server database is not configured yet." }, 503);
  }
  if (!existingOtp.ok) {
    return jsonResp({ ok: false, error: "Auth OTP table missing. Run the latest SQL migration in Supabase." }, 503);
  }
  if (Array.isArray(existingOtp.data) && existingOtp.data.length > 0) {
    const createdMs = Date.parse(existingOtp.data[0].created_at || "");
    if (!Number.isNaN(createdMs)) {
      const elapsedSec = Math.floor((Date.now() - createdMs) / 1000);
      if (elapsedSec < 30) {
        return jsonResp({
          ok: false,
          cooldown_sec: 30 - elapsedSec,
          error: `Please wait ${30 - elapsedSec}s before requesting another code.`
        }, 429);
      }
    }
  }

  // Check if user already exists in public.users
  let isExisting = false;
  let knownName = name;
  const userLookup = await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}&select=name,tier`);
  if (userLookup.ok && Array.isArray(userLookup.data) && userLookup.data.length > 0) {
    isExisting = true;
    if (!knownName && userLookup.data[0].name) knownName = String(userLookup.data[0].name);
  }

  // Generate cryptographically secure 6-digit OTP & store only salted HMAC hash
  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString("hex");
  const otpHash = hashOtp(env, email, otp, salt);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const saveRes = await supaFetch(env, "auth_otps?on_conflict=email", {
    method: "POST",
    headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      email,
      otp_salt: salt,
      otp_hash: otpHash,
      pending_name: knownName,
      attempts: 0,
      expires_at: expiresAt,
      created_at: new Date().toISOString()
    })
  });

  if (!saveRes.ok) {
    return jsonResp({ ok: false, error: "Could not create verification code. Please try again." }, 500);
  }

  const displayName = knownName || email.split("@")[0] || "Trader";
  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0e1629;color:#f8fafc;border-radius:14px;">
      <h2 style="color:#38bdf8;margin-top:0;">AstraTrade Pro Verification Code</h2>
      <p>Hi ${escHtml(displayName)},</p>
      <p>Use this one-time 6-digit code to sign in to <b>AstraTrade Pro</b> (works on both website and Android APK):</p>
      <div style="background:#050912;border:1.5px solid #38bdf8;border-radius:12px;padding:18px;text-align:center;font-family:monospace;font-size:30px;font-weight:900;color:#38bdf8;letter-spacing:8px;margin:18px 0;">
        ${otp}
      </div>
      <p style="font-size:13px;color:#cbd5e1;">This code expires in <b>10 minutes</b> and can only be used once. Zero passwords are stored on our servers, and your broker API keys always remain strictly encrypted on your phone.</p>
      <p style="font-size:12px;color:#94a3b8;border-top:1px solid #1d2c4a;padding-top:12px;margin-top:18px;">
        If you did not request this code, you can safely ignore this email.<br/>
        Support: <b>${EMAIL_DIRECTORY.support}</b>
      </p>
    </div>`;

  const mailRes = await sendTransactionalEmail(env, {
    toEmail: email,
    toName: displayName,
    fromName: "AstraTrade Pro Login",
    replyTo: EMAIL_DIRECTORY.support,
    subject: `${otp} is your AstraTrade Pro login code`,
    html
  });

  if (!mailRes.sent) {
    return jsonResp({
      ok: false,
      error: "Could not send login email right now. Check RESEND_API_KEY configuration or try again shortly."
    }, 502);
  }

  return jsonResp({
    ok: true,
    email,
    is_existing: isExisting,
    expires_in_sec: 600,
    message: `6-digit verification code sent to ${email}.`
  });
}
