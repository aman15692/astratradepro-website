import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import {
  EMAIL_DIRECTORY,
  escHtml,
  extractSignupTrialConfig,
  formatYyyymmddToIso,
  generateLicenseKey,
  getIstDateYyyymmdd,
  jsonResp,
  sendLicenseEmail,
  sendTransactionalEmail,
  supaFetch,
  verifyLicenseCrypto
} from "../_shared.js";

const DEPT_SENDERS = {
  support:    { email: EMAIL_DIRECTORY.support,    name: "AstraTrade Pro Support" },
  activation: { email: EMAIL_DIRECTORY.activation, name: "AstraTrade Pro Activation" },
  billing:    { email: EMAIL_DIRECTORY.support,    name: "AstraTrade Pro Support" },
  contact:    { email: EMAIL_DIRECTORY.contact,    name: "AstraTrade Pro Team" },
  admin:      { email: EMAIL_DIRECTORY.admin,      name: "AstraTrade Pro Admin" }
};

function isAuthorized(request, env) {
  const expected = env.ADMIN_API_SECRET || "";
  const got = request.headers.get("x-admin-secret") || "";
  if (!expected || expected.length < 12 || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

function normalizeTrialInput(raw) {
  const daysNum = Math.max(1, Math.min(365, Math.round(Number(raw?.days || 15) || 15)));
  const tierVal = String(raw?.tier || "ENTERPRISE").trim().toUpperCase();
  const safeTier = tierVal === "PRO" ? "PRO" : "ENTERPRISE";
  return {
    enabled: Boolean(raw?.enabled),
    tier: safeTier,
    days: daysNum,
    send_email: raw?.send_email !== false,
    badge: String(raw?.badge || `${daysNum} DAYS FREE ${safeTier === "PRO" ? "PRO TRADER" : "ENTERPRISE"} TRIAL`).trim().slice(0, 80),
    headline: String(
      raw?.headline ||
      `Sign up free with Email OTP and unlock ${daysNum} Days of ${safeTier === "PRO" ? "Pro Trader" : "Enterprise Desk"} automatically — no card required.`
    ).trim().slice(0, 220)
  };
}

function extractStoreLinks(cfgRow) {
  const sb = (cfgRow?.sale_banner && typeof cfgRow.sale_banner === "object") ? cfgRow.sale_banner : {};
  const sl = (sb.store_links && typeof sb.store_links === "object") ? sb.store_links : {};
  return {
    phonepe_store_url: String(cfgRow?.phonepe_store_url || sl.phonepe_store_url || "").trim(),
    uptodown_store_url: String(cfgRow?.uptodown_store_url || sl.uptodown_store_url || "").trim()
  };
}

function makeManualTicketId() {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const y = String(ist.getUTCFullYear()).slice(-2);
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ATRD-TKT-${y}${m}${d}-${rand}`;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  if (!isAuthorized(request, env)) return jsonResp({ error: "Unauthorized" }, 401);

  let body = {};
  if (request.method === "POST") {
    try { body = await request.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }
  }
  const action = body.action || "list";

  // 1. Live System Health & Environment Diagnostics (never exposes secret values)
  if (action === "health") {
    const envStatus = {
      supabase: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
      license_salt: Boolean(env.LICENSE_SECRET_SALT),
      resend: Boolean(env.RESEND_API_KEY),
      brevo: Boolean(env.BREVO_API_KEY),
      email_provider: env.RESEND_API_KEY ? "resend" : (env.BREVO_API_KEY ? "brevo" : "none"),
      razorpay_webhook: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
      youtube_channel_id: Boolean(env.YOUTUBE_CHANNEL_ID),
      admin_secret: Boolean(env.ADMIN_API_SECRET)
    };
    const [uRes, tRes, cRes] = await Promise.all([
      supaFetch(env, "users?select=tier,status,expires_at,source,amount_inr&limit=1000"),
      supaFetch(env, "support_tickets?select=status&limit=500"),
      supaFetch(env, "app_config?id=eq.production&select=*")
    ]);
    const users = (uRes.ok && Array.isArray(uRes.data)) ? uRes.data : [];
    const tickets = (tRes.ok && Array.isArray(tRes.data)) ? tRes.data : [];
    const cfgRow = (cRes.ok && Array.isArray(cRes.data) && cRes.data.length) ? cRes.data[0] : null;
    const todayIso = formatYyyymmddToIso(getIstDateYyyymmdd(0));

    let paidCount = 0;
    let activeTrialCount = 0;
    let entCount = 0;
    let proCount = 0;
    let starterCount = 0;
    let revokedCount = 0;
    let totalRevenueInr = 0;

    for (const u of users) {
      const st = String(u.status || "active").toLowerCase();
      const tier = String(u.tier || "STARTER").toUpperCase();
      const amt = Number(u.amount_inr || 0);
      totalRevenueInr += amt > 0 ? amt : 0;
      if (st === "revoked") { revokedCount++; continue; }
      if (tier === "ENTERPRISE") entCount++;
      else if (tier === "PRO") proCount++;
      else starterCount++;
      if (amt > 0) paidCount++;
      else if ((tier === "ENTERPRISE" || tier === "PRO") && u.expires_at && String(u.expires_at).slice(0, 10) >= todayIso) {
        activeTrialCount++;
      }
    }

    const openTickets = tickets.filter(t => String(t.status || "open").toLowerCase() !== "resolved").length;
    return jsonResp({
      ok: true,
      server_date_ist: todayIso,
      env_status: envStatus,
      supabase_ok: Boolean(uRes.ok && cRes.ok),
      stats: {
        total_users: users.length,
        enterprise_users: entCount,
        pro_users: proCount,
        starter_users: starterCount,
        revoked_users: revokedCount,
        paid_users: paidCount,
        active_trials: activeTrialCount,
        total_revenue_inr: totalRevenueInr,
        open_tickets: openTickets,
        total_tickets: tickets.length
      },
      signup_trial: extractSignupTrialConfig(cfgRow),
      app_latest_version: cfgRow?.app_latest_version || "12.17"
    });
  }

  // 2. Send Diagnostic Test Email
  if (action === "test_email") {
    const toEmail = String(body.email || EMAIL_DIRECTORY.admin).trim().toLowerCase();
    if (!toEmail || !toEmail.includes("@")) return jsonResp({ ok: false, error: "Valid recipient email required." }, 400);
    const mailRes = await sendTransactionalEmail(env, {
      toEmail,
      toName: "AstraTrade Owner",
      fromName: "AstraTrade Pro Diagnostics",
      replyTo: EMAIL_DIRECTORY.support,
      subject: "[AstraTrade Pro] Owner Console Email Delivery Test",
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:22px;background:#0e1629;color:#f8fafc;border-radius:12px;">
        <h3 style="color:#10b981;margin-top:0;">Email Delivery Is Working!</h3>
        <p>Your AstraTrade Pro Cloudflare Worker successfully delivered this test email from <b>${EMAIL_DIRECTORY.activation}</b>.</p>
        <p style="font-size:12px;color:#94a3b8;">Timestamp (UTC): ${new Date().toISOString()}</p>
      </div>`
    });
    return jsonResp({ ok: mailRes.sent, ...mailRes });
  }

  // 3. List Users
  if (action === "list") {
    const r = await supaFetch(env, "users?select=*&order=updated_at.desc&limit=500");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    return jsonResp({ ok: true, users: Array.isArray(r.data) ? r.data : [] });
  }

  // 4. Get Live App Config
  if (action === "get_config") {
    const r = await supaFetch(env, "app_config?id=eq.production&select=*");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    if (!r.ok || !Array.isArray(r.data) || !r.data.length) {
      return jsonResp({ error: "app_config production row not found. Run supabase_schema.sql first." }, 404);
    }
    const cfg = { ...r.data[0], ...extractStoreLinks(r.data[0]) };
    return jsonResp({ ok: true, config: cfg, signup_trial: extractSignupTrialConfig(cfg) });
  }

  // 5. Fast 1-Click Update for Signup Auto-Trial (zero redeploy!)
  if (action === "update_trial") {
    const trialObj = normalizeTrialInput(body.signup_trial || body);
    const curRes = await supaFetch(env, "app_config?id=eq.production&select=sale_banner");
    if (curRes.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    if (!curRes.ok || !Array.isArray(curRes.data) || !curRes.data.length) {
      return jsonResp({ error: "app_config production row not found." }, 404);
    }
    const existingBanner = (curRes.data[0].sale_banner && typeof curRes.data[0].sale_banner === "object")
      ? { ...curRes.data[0].sale_banner }
      : { enabled: false, badge: "", title: "", subtitle: "", ends_text: "" };
    existingBanner.signup_trial = trialObj;

    const r = await supaFetch(env, "app_config?id=eq.production", {
      method: "PATCH",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify({
        sale_banner: existingBanner,
        updated_at: new Date().toISOString()
      })
    });
    if (!r.ok) {
      return jsonResp({
        error: "Could not save trial settings to app_config.sale_banner.",
        details: r.data
      }, 500);
    }
    const updatedRow = Array.isArray(r.data) ? r.data[0] : r.data;
    return jsonResp({ ok: true, signup_trial: extractSignupTrialConfig(updatedRow), config: updatedRow });
  }

  // 6. Update Full App Config
  if (action === "update_config") {
    if (!Array.isArray(body.plans)) return jsonResp({ error: "plans array is required" }, 400);
    const patchPayload = {
      plans: body.plans,
      updated_at: new Date().toISOString()
    };
    if (body.app_min_version !== undefined && String(body.app_min_version).trim()) {
      patchPayload.app_min_version = String(body.app_min_version).trim();
    }
    if (body.app_latest_version) patchPayload.app_latest_version = String(body.app_latest_version).trim();
    if (body.apk_download_url) patchPayload.apk_download_url = String(body.apk_download_url).trim();
    if (body.billing_notice !== undefined) patchPayload.billing_notice = String(body.billing_notice || "").trim();

    if (
      body.sale_banner !== undefined ||
      body.signup_trial !== undefined ||
      body.phonepe_store_url !== undefined ||
      body.uptodown_store_url !== undefined
    ) {
      const curRes = await supaFetch(env, "app_config?id=eq.production&select=sale_banner");
      const prevBanner = (curRes.ok && Array.isArray(curRes.data) && curRes.data[0]?.sale_banner && typeof curRes.data[0].sale_banner === "object")
        ? { ...curRes.data[0].sale_banner }
        : {};
      const nextBanner = body.sale_banner && typeof body.sale_banner === "object"
        ? { ...prevBanner, ...body.sale_banner }
        : { ...prevBanner };
      if (body.signup_trial && typeof body.signup_trial === "object") {
        nextBanner.signup_trial = normalizeTrialInput(body.signup_trial);
      }
      if (body.phonepe_store_url !== undefined || body.uptodown_store_url !== undefined) {
        const prevLinks = (prevBanner.store_links && typeof prevBanner.store_links === "object") ? { ...prevBanner.store_links } : {};
        if (body.phonepe_store_url !== undefined) prevLinks.phonepe_store_url = String(body.phonepe_store_url || "").trim().slice(0, 400);
        if (body.uptodown_store_url !== undefined) prevLinks.uptodown_store_url = String(body.uptodown_store_url || "").trim().slice(0, 400);
        nextBanner.store_links = prevLinks;
      }
      patchPayload.sale_banner = nextBanner;
    }

    let r = await supaFetch(env, "app_config?id=eq.production", {
      method: "PATCH",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify(patchPayload)
    });
    if (!r.ok && patchPayload.sale_banner !== undefined) {
      delete patchPayload.sale_banner;
      r = await supaFetch(env, "app_config?id=eq.production", {
        method: "PATCH",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify(patchPayload)
      });
    }
    if (!r.ok) return jsonResp({ error: "Failed to update app_config", details: r.data }, 500);
    const rawUpdated = Array.isArray(r.data) ? r.data[0] : r.data;
    const updatedRow = rawUpdated ? { ...rawUpdated, ...extractStoreLinks(rawUpdated) } : rawUpdated;
    return jsonResp({ ok: true, config: updatedRow, signup_trial: extractSignupTrialConfig(updatedRow) });
  }

  // 7. Issue / Extend Friend or Customer License Key
  if (action === "issue_key") {
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || (email.includes("@") ? email.split("@")[0] : "Trader")).trim().slice(0, 64);
    const tier = String(body.tier || "ENTERPRISE").trim().toUpperCase();
    const daysNum = Number(body.days || 0);
    let expiresYyyymmdd = String(body.expires_yyyymmdd || "").replace(/-/g, "").trim();
    if (!expiresYyyymmdd && daysNum > 0) {
      expiresYyyymmdd = getIstDateYyyymmdd(daysNum);
    }
    const amountInr = Number(body.amount_inr || 0);
    const sendEmailFlag = body.send_email !== false;
    const isTrialFlag = Boolean(body.is_trial) || (amountInr === 0 && Boolean(expiresYyyymmdd));
    const source = String(body.source || (expiresYyyymmdd ? "FRIEND_TRIAL" : "OWNER_ISSUED")).trim().slice(0, 32);

    if (!email || !email.includes("@")) return jsonResp({ error: "Valid email required" }, 400);
    if (!["STARTER", "PRO", "ENTERPRISE"].includes(tier)) return jsonResp({ error: "Invalid tier" }, 400);

    const licenseKey = tier === "STARTER" ? "" : generateLicenseKey(env, email, tier, expiresYyyymmdd);
    const expiresIso = formatYyyymmddToIso(expiresYyyymmdd) || null;

    const upRes = await supaFetch(env, "users?on_conflict=email", {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        email,
        name,
        tier,
        license_key: licenseKey,
        amount_inr: amountInr,
        status: "active",
        expires_at: expiresIso,
        source,
        updated_at: new Date().toISOString()
      })
    });
    if (!upRes.ok) {
      return jsonResp({ error: "Failed to save user key in Supabase", details: upRes.data }, 500);
    }

    let mailRes = { sent: false, provider: "skipped", status: 0, error: "" };
    if (sendEmailFlag && licenseKey) {
      mailRes = await sendLicenseEmail(env, {
        toEmail: email,
        toName: name,
        tier,
        licenseKey,
        expires: expiresIso || "",
        amountInr,
        isTrial: isTrialFlag,
        trialDays: daysNum > 0 ? daysNum : 15
      });
    }
    return jsonResp({
      ok: true,
      email,
      name,
      tier,
      license_key: licenseKey,
      expires: expiresIso || "",
      email_sent: Boolean(mailRes.sent),
      email_provider: mailRes.provider || "",
      email_status: mailRes.status || 0,
      email_error: mailRes.error || ""
    });
  }

  // 8. Verify Any Email + License Key Pair (Instant Troubleshooter)
  if (action === "verify_key") {
    const email = String(body.email || "").trim().toLowerCase();
    const licenseKey = String(body.license_key || "").trim().toUpperCase();
    if (!email || !licenseKey) return jsonResp({ ok: false, error: "Email and license key are required." }, 400);
    const cryptoVer = verifyLicenseCrypto(env, licenseKey, email);
    const dbRes = await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}&select=email,name,tier,status,license_key,expires_at,amount_inr,source`);
    const dbRow = (dbRes.ok && Array.isArray(dbRes.data) && dbRes.data.length) ? dbRes.data[0] : null;
    return jsonResp({
      ok: true,
      crypto: cryptoVer,
      db_user: dbRow,
      revoked: String(dbRow?.status || "").toLowerCase() === "revoked"
    });
  }

  // 9. Resend Existing License Email to Any User
  if (action === "resend_key_email") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) return jsonResp({ error: "Valid email required" }, 400);
    const uRes = await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}&select=*`);
    if (!uRes.ok || !Array.isArray(uRes.data) || !uRes.data.length) {
      return jsonResp({ error: "User not found in Supabase." }, 404);
    }
    const u = uRes.data[0];
    if (!u.license_key) return jsonResp({ error: "This user is on Starter and has no license key to email." }, 400);
    const mailRes = await sendLicenseEmail(env, {
      toEmail: u.email,
      toName: u.name || "Trader",
      tier: String(u.tier || "ENTERPRISE").toUpperCase(),
      licenseKey: String(u.license_key).trim(),
      expires: u.expires_at ? String(u.expires_at).slice(0, 10) : "",
      amountInr: Number(u.amount_inr || 0),
      isTrial: Number(u.amount_inr || 0) === 0 && Boolean(u.expires_at)
    });
    return jsonResp({
      ok: Boolean(mailRes.sent),
      email: u.email,
      email_sent: Boolean(mailRes.sent),
      email_provider: mailRes.provider || "",
      email_status: mailRes.status || 0,
      email_error: mailRes.error || ""
    });
  }

  // 10. Revoke / Reactivate User Status
  if (action === "set_status") {
    const email = String(body.email || "").trim().toLowerCase();
    const status = String(body.status || "active").trim().toLowerCase();
    if (!email || !["active", "revoked"].includes(status)) return jsonResp({ error: "Invalid params" }, 400);
    await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
    return jsonResp({ ok: true, email, status });
  }

  // 11. Send Custom Branded Email (Single Recipient OR User Segment Broadcast, max 30 per batch)
  if (action === "send_custom_email") {
    const deptKey = String(body.from_dept || "support").trim().toLowerCase();
    const sender = DEPT_SENDERS[deptKey] || DEPT_SENDERS.support;
    const subject = String(body.subject || "").trim().slice(0, 180);
    const message = String(body.message || "").trim().slice(0, 6000);
    const ctaText = String(body.cta_text || "").trim().slice(0, 60);
    const ctaUrl = String(body.cta_url || "").trim().slice(0, 300);
    const mode = String(body.mode || "single").trim().toLowerCase();

    if (!subject || !message) return jsonResp({ error: "Subject and message body are required." }, 400);

    let recipients = [];
    if (mode === "segment") {
      const segment = String(body.segment || "TRIALS").trim().toUpperCase();
      const uRes = await supaFetch(env, "users?select=email,name,tier,status,expires_at,amount_inr&order=updated_at.desc&limit=200");
      const allUsers = (uRes.ok && Array.isArray(uRes.data)) ? uRes.data : [];
      const todayIso = formatYyyymmddToIso(getIstDateYyyymmdd(0));
      const filtered = allUsers.filter(u => {
        if (!u.email || String(u.status || "active").toLowerCase() === "revoked") return false;
        const tier = String(u.tier || "STARTER").toUpperCase();
        const amt = Number(u.amount_inr || 0);
        const exp = u.expires_at ? String(u.expires_at).slice(0, 10) : "";
        if (segment === "ALL") return true;
        if (segment === "STARTER") return tier === "STARTER";
        if (segment === "PRO") return tier === "PRO";
        if (segment === "ENTERPRISE") return tier === "ENTERPRISE";
        if (segment === "PAID") return amt > 0;
        if (segment === "TRIALS") return amt === 0 && (tier === "ENTERPRISE" || tier === "PRO") && exp >= todayIso;
        if (segment === "EXPIRED_TRIALS") return amt === 0 && exp && exp < todayIso;
        return false;
      });
      recipients = filtered.slice(0, 30).map(u => ({ email: u.email, name: u.name || "Trader" }));
    } else {
      const rawEmails = String(body.to_email || "")
        .split(/[\n,;]+/)
        .map(s => s.trim().toLowerCase())
        .filter(s => s.includes("@"));
      const unique = [...new Set(rawEmails)].slice(0, 25);
      recipients = unique.map(em => ({ email: em, name: String(body.to_name || "").trim() || em.split("@")[0] }));
    }

    if (!recipients.length) {
      return jsonResp({ ok: false, error: "No valid recipients matched this target." }, 400);
    }

    const safeCta = ctaText && /^https?:\/\//i.test(ctaUrl)
      ? `<div style="margin:20px 0 8px;text-align:center;"><a href="${escHtml(ctaUrl)}" style="display:inline-block;padding:11px 22px;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:800;text-decoration:none;">${escHtml(ctaText)}</a></div>`
      : "";

    let sentCount = 0;
    const failures = [];
    for (const rcp of recipients) {
      const personalizedMsg = message.replace(/\{\{name\}\}/gi, rcp.name || "Trader");
      const html = `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0e1629;color:#f8fafc;border-radius:14px;">
          <h2 style="color:#38bdf8;margin-top:0;">${escHtml(subject)}</h2>
          <p>Hi ${escHtml(rcp.name || "Trader")},</p>
          <div style="color:#e2e8f0;line-height:1.65;white-space:pre-line;">${escHtml(personalizedMsg)}</div>
          ${safeCta}
          <p style="font-size:12px;color:#94a3b8;border-top:1px solid #1d2c4a;padding-top:12px;margin-top:20px;">
            Sent by <b>${escHtml(sender.name)}</b> (${escHtml(sender.email)})<br/>
            Website: <a href="https://astratradepro.in" style="color:#38bdf8;">astratradepro.in</a> • 9-Broker Guide: <a href="https://astratradepro.in/guide.html" style="color:#38bdf8;">astratradepro.in/guide.html</a><br/>
            <i>Disclaimer: AstraTrade Pro is self-directed technical analytics &amp; risk-discipline software — not SEBI-registered investment advice.</i>
          </p>
        </div>`;
      const res = await sendTransactionalEmail(env, {
        toEmail: rcp.email,
        toName: rcp.name,
        fromName: sender.name,
        fromAddr: sender.email,
        replyTo: sender.email,
        subject,
        html
      });
      if (res.sent) sentCount++;
      else failures.push({ email: rcp.email, provider: res.provider, status: res.status, error: res.error });
    }

    return jsonResp({
      ok: sentCount > 0,
      from_email: sender.email,
      total_targeted: recipients.length,
      sent_count: sentCount,
      failed_count: failures.length,
      failures: failures.slice(0, 5)
    });
  }

  // 12. List Support Tickets
  if (action === "list_tickets") {
    const r = await supaFetch(env, "support_tickets?select=*&order=created_at.desc&limit=200");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    return jsonResp({ ok: true, tickets: Array.isArray(r.data) ? r.data : [] });
  }

  // 13. Create Manual Support Ticket from Owner Console (e.g., WhatsApp/Phone issue)
  if (action === "create_ticket") {
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || (email.includes("@") ? email.split("@")[0] : "Trader")).trim().slice(0, 80);
    const category = String(body.category || "SUPPORT").trim().toUpperCase();
    const subject = String(body.subject || "Manual Support Ticket").trim().slice(0, 140);
    const message = String(body.message || "").trim().slice(0, 2000);
    const broker = String(body.broker || "").trim().slice(0, 40);
    const paymentId = String(body.payment_id || "").trim().slice(0, 60);
    if (!email || !email.includes("@") || !message) {
      return jsonResp({ error: "Customer email and issue description are required." }, 400);
    }
    const ticketId = makeManualTicketId();
    const nowIso = new Date().toISOString();
    const dbRes = await supaFetch(env, "support_tickets", {
      method: "POST",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({
        ticket_id: ticketId,
        name,
        email,
        category,
        department_email: EMAIL_DIRECTORY.support,
        broker,
        payment_id: paymentId,
        subject,
        message,
        status: "open",
        source: "OWNER_CONSOLE",
        created_at: nowIso,
        updated_at: nowIso
      })
    });
    if (!dbRes.ok) return jsonResp({ error: "Failed to create ticket in Supabase", details: dbRes.data }, 500);
    return jsonResp({ ok: true, ticket_id: ticketId });
  }

  // 14. Update Ticket Status
  if (action === "update_ticket") {
    const ticketId = String(body.ticket_id || "").trim();
    const status = String(body.status || "resolved").trim().toLowerCase();
    if (!ticketId || !["open", "in_progress", "resolved"].includes(status)) {
      return jsonResp({ error: "Invalid ticket params" }, 400);
    }
    await supaFetch(env, `support_tickets?ticket_id=eq.${encodeURIComponent(ticketId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
    return jsonResp({ ok: true, ticket_id: ticketId, status });
  }

  // 15. Reply Directly to Support Ticket via Email (from chosen official department)
  if (action === "reply_ticket") {
    const ticketId = String(body.ticket_id || "").trim();
    const toEmail = String(body.email || "").trim().toLowerCase();
    const toName = String(body.name || "Trader").trim();
    const replyText = String(body.reply_text || "").trim();
    const nextStatus = String(body.status || "in_progress").trim().toLowerCase();
    const deptKey = String(body.from_dept || "support").trim().toLowerCase();
    const sender = DEPT_SENDERS[deptKey] || DEPT_SENDERS.support;

    if (!ticketId || !toEmail || !replyText) {
      return jsonResp({ error: "ticket_id, email, and reply_text are required." }, 400);
    }
    const mailRes = await sendTransactionalEmail(env, {
      toEmail,
      toName,
      fromName: sender.name,
      fromAddr: sender.email,
      replyTo: sender.email,
      subject: `Re: [${ticketId}] AstraTrade Pro Support Update`,
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:22px;background:#0e1629;color:#f8fafc;border-radius:12px;">
        <h3 style="color:#38bdf8;margin-top:0;">Support Update — ${escHtml(ticketId)}</h3>
        <p>Hi ${escHtml(toName)},</p>
        <div style="background:#050912;border:1px solid #1d2c4a;border-radius:10px;padding:14px;color:#e2e8f0;line-height:1.6;white-space:pre-line;">${escHtml(replyText)}</div>
        <p style="font-size:12px;color:#94a3b8;margin-top:16px;">Reply directly to this email if you need any further help.<br/>— ${escHtml(sender.name)} (${escHtml(sender.email)})</p>
      </div>`
    });
    if (["open", "in_progress", "resolved"].includes(nextStatus)) {
      await supaFetch(env, `support_tickets?ticket_id=eq.${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, updated_at: new Date().toISOString() })
      });
    }
    return jsonResp({
      ok: Boolean(mailRes.sent),
      ticket_id: ticketId,
      status: nextStatus,
      email_sent: Boolean(mailRes.sent),
      email_provider: mailRes.provider || "",
      email_status: mailRes.status || 0,
      email_error: mailRes.error || ""
    });
  }

  // 16. Permanently Delete User(s) from Supabase (Single or Bulk)
  if (action === "delete_user") {
    const rawList = Array.isArray(body.emails)
      ? body.emails
      : (body.email ? [body.email] : []);
    const emails = [...new Set(rawList.map(e => String(e || "").trim().toLowerCase()).filter(e => e.includes("@")))].slice(0, 50);
    if (!emails.length) return jsonResp({ error: "Valid email is required." }, 400);

    let deletedCount = 0;
    const errors = [];
    for (const em of emails) {
      const delRes = await supaFetch(env, `users?email=eq.${encodeURIComponent(em)}`, {
        method: "DELETE",
        headers: { "Prefer": "return=minimal" }
      });
      if (delRes.ok) {
        deletedCount++;
        // Best-effort cleanup of any pending email OTP records for this email
        try {
          await supaFetch(env, `email_otps?email=eq.${encodeURIComponent(em)}`, { method: "DELETE" });
        } catch {}
      } else {
        errors.push({ email: em, error: delRes.data || `HTTP ${delRes.status}` });
      }
    }
    if (deletedCount === 0) {
      return jsonResp({ ok: false, error: "Failed to delete user from Supabase.", details: errors }, 500);
    }
    return jsonResp({ ok: true, deleted_count: deletedCount, emails, errors });
  }

  // 17. Permanently Delete Support Ticket from Supabase
  if (action === "delete_ticket") {
    const ticketId = String(body.ticket_id || "").trim();
    if (!ticketId) return jsonResp({ error: "ticket_id is required." }, 400);
    const delRes = await supaFetch(env, `support_tickets?ticket_id=eq.${encodeURIComponent(ticketId)}`, {
      method: "DELETE",
      headers: { "Prefer": "return=minimal" }
    });
    if (!delRes.ok) {
      return jsonResp({ ok: false, error: "Failed to delete ticket from Supabase.", details: delRes.data }, 500);
    }
    return jsonResp({ ok: true, ticket_id: ticketId, deleted: true });
  }

  return jsonResp({ error: "Unknown action" }, 400);
}
