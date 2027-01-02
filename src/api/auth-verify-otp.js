import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import {
  extractSignupTrialConfig,
  formatYyyymmddToIso,
  generateLicenseKey,
  getIstDateYyyymmdd,
  jsonResp,
  sendLicenseEmail,
  supaFetch,
  verifyLicenseCrypto
} from "../_shared.js";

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

  const server_date_ist = getIstDateYyyymmdd(0);
  const email = String(body.email || "").trim().toLowerCase();
  const otp = String(body.otp || "").replace(/\D/g, "").trim();
  const inputName = String(body.name || "").trim().slice(0, 64);
  const inputKey = String(body.license_key || "").trim().toUpperCase();
  const source = String(body.source || "WEBSITE").trim().slice(0, 32);

  if (!email || !email.includes("@")) {
    return jsonResp({ ok: false, server_date_ist, error: "Valid email address is required." }, 400);
  }
  if (!/^\d{6}$/.test(otp)) {
    return jsonResp({ ok: false, server_date_ist, error: "Enter the 6-digit code sent to your email." }, 400);
  }

  // If user also typed a commercial license key, validate it BEFORE consuming the OTP
  let validatedInputVer = null;
  if (inputKey && !inputKey.startsWith("ATRD-OWN-")) {
    validatedInputVer = verifyLicenseCrypto(env, inputKey, email);
    if (!validatedInputVer.valid) {
      return jsonResp({
        ok: false,
        server_date_ist,
        error: validatedInputVer.error || "Invalid or expired license key for this email."
      }, 400);
    }
  }

  // Fetch OTP record
  const otpRes = await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}&select=*`);
  if (otpRes.unconfigured || !otpRes.ok) {
    return jsonResp({ ok: false, server_date_ist, error: "Verification service unavailable. Try again shortly." }, 503);
  }
  if (!Array.isArray(otpRes.data) || otpRes.data.length === 0) {
    return jsonResp({ ok: false, server_date_ist, error: "No active code found for this email. Request a new 6-digit code." }, 400);
  }

  const row = otpRes.data[0];
  const expMs = Date.parse(row.expires_at || "");
  if (Number.isNaN(expMs) || Date.now() > expMs) {
    await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
    return jsonResp({ ok: false, server_date_ist, error: "Verification code expired. Tap Resend Code to get a fresh one." }, 400);
  }

  const attempts = Number(row.attempts || 0);
  if (attempts >= 5) {
    await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
    return jsonResp({ ok: false, server_date_ist, error: "Too many wrong attempts. Request a new 6-digit code." }, 429);
  }

  const expectedHash = hashOtp(env, email, otp, String(row.otp_salt || ""));
  const storedHash = String(row.otp_hash || "");
  const matched =
    expectedHash.length === storedHash.length &&
    crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(storedHash));

  if (!matched) {
    const nextAttempts = attempts + 1;
    if (nextAttempts >= 5) {
      await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
      return jsonResp({ ok: false, server_date_ist, error: "5 incorrect attempts — code invalidated. Request a new code." }, 401);
    }
    await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify({ attempts: nextAttempts })
    });
    return jsonResp({
      ok: false,
      server_date_ist,
      error: `Incorrect 6-digit code (${5 - nextAttempts} attempts remaining).`
    }, 401);
  }

  // Consume single-use OTP immediately
  await supaFetch(env, `auth_otps?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });

  // Sync user profile & active license from public.users
  const uRes = await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}&select=*`);
  const existing = (uRes.ok && Array.isArray(uRes.data) && uRes.data.length > 0) ? uRes.data[0] : null;
  const nowIso = new Date().toISOString();

  const finalName = (
    String(existing?.name || "").trim() ||
    inputName ||
    String(row.pending_name || "").trim() ||
    email.split("@")[0]
  ).slice(0, 64);

  let finalTier = "STARTER";
  let finalKey = "";
  let finalExpires = "";
  let finalStatus = String(existing?.status || "active").toLowerCase();
  let isRevoked = finalStatus === "revoked";
  let trialGranted = false;
  let trialDays = 0;
  let finalSource = source;

  if (!isRevoked && validatedInputVer && validatedInputVer.valid) {
    finalTier = validatedInputVer.tier;
    finalKey = inputKey;
    finalExpires = validatedInputVer.expires || "";
  } else if (!isRevoked && existing && existing.license_key) {
    const dbKey = String(existing.license_key).trim().toUpperCase();
    const dbVer = verifyLicenseCrypto(env, dbKey, email);
    if (dbVer.valid) {
      finalTier = dbVer.tier;
      finalKey = dbKey;
      finalExpires = dbVer.expires || "";
    } else if (dbVer.expired) {
      // Preserve expired key so returning user cannot claim a second free trial and APK shows renewal state
      finalTier = "STARTER";
      finalKey = dbKey;
      finalExpires = "";
    }
  } else if (
    !isRevoked &&
    env.LICENSE_SECRET_SALT &&
    (!existing || (!existing.license_key && String(existing.source || "").toUpperCase() === "IOS_WAITLIST"))
  ) {
    // Brand-new signup (or iOS waitlist lead never granted a key): check live Owner Console Auto-Trial toggle
    try {
      const cfgRes = await supaFetch(env, "app_config?id=eq.production&select=sale_banner");
      if (cfgRes.ok && Array.isArray(cfgRes.data) && cfgRes.data.length > 0) {
        const trialCfg = extractSignupTrialConfig(cfgRes.data[0]);
        if (trialCfg.enabled && trialCfg.days > 0) {
          const expYyyymmdd = getIstDateYyyymmdd(trialCfg.days);
          finalKey = generateLicenseKey(env, email, trialCfg.tier, expYyyymmdd);
          finalTier = trialCfg.tier;
          finalExpires = formatYyyymmddToIso(expYyyymmdd);
          trialGranted = true;
          trialDays = trialCfg.days;
          finalSource = `AUTO_TRIAL_${source}`.slice(0, 32);

          if (trialCfg.send_email) {
            await sendLicenseEmail(env, {
              toEmail: email,
              toName: finalName,
              tier: finalTier,
              licenseKey: finalKey,
              expires: finalExpires,
              isTrial: true,
              trialDays
            }).catch(() => {});
          }
        }
      }
    } catch {
      // Never block OTP sign-in if trial lookup fails
    }
  }

  if (existing) {
    const patchBody = {
      name: finalName,
      source: trialGranted ? finalSource : (source || existing.source || "WEBSITE"),
      last_seen_at: nowIso,
      updated_at: nowIso
    };
    if (!isRevoked && ((validatedInputVer && validatedInputVer.valid) || trialGranted)) {
      patchBody.tier = finalTier;
      patchBody.license_key = finalKey;
      patchBody.expires_at = finalExpires || null;
    }
    await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify(patchBody)
    });
  } else {
    await supaFetch(env, "users", {
      method: "POST",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({
        email,
        name: finalName,
        tier: finalTier,
        license_key: finalKey,
        amount_inr: 0,
        status: "active",
        expires_at: finalExpires || null,
        source: finalSource,
        last_seen_at: nowIso,
        updated_at: nowIso
      })
    });
  }

  return jsonResp({
    ok: true,
    server_date_ist,
    trial_granted: trialGranted,
    trial_days: trialDays,
    user: {
      name: finalName,
      email,
      tier: finalTier,
      license_key: finalKey,
      expires: finalExpires,
      status: finalStatus,
      revoked: isRevoked
    }
  });
}
