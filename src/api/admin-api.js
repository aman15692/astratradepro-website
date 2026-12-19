import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import { generateLicenseKey, jsonResp, sendLicenseEmail, supaFetch } from "../_shared.js";

function isAuthorized(request, env) {
  const expected = env.ADMIN_API_SECRET || "";
  const got = request.headers.get("x-admin-secret") || "";
  if (!expected || expected.length < 12 || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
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

  if (action === "list") {
    const r = await supaFetch(env, "users?select=*&order=updated_at.desc&limit=500");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    return jsonResp({ ok: true, users: Array.isArray(r.data) ? r.data : [] });
  }

  if (action === "get_config") {
    const r = await supaFetch(env, "app_config?id=eq.production&select=*");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    if (!r.ok || !Array.isArray(r.data) || !r.data.length) {
      return jsonResp({ error: "app_config production row not found. Run supabase_schema.sql first." }, 404);
    }
    return jsonResp({ ok: true, config: r.data[0] });
  }

  if (action === "update_config") {
    if (!Array.isArray(body.plans)) return jsonResp({ error: "plans array is required" }, 400);
    const patchPayload = {
      plans: body.plans,
      updated_at: new Date().toISOString()
    };
    if (body.app_latest_version) patchPayload.app_latest_version = String(body.app_latest_version).trim();
    if (body.apk_download_url) patchPayload.apk_download_url = String(body.apk_download_url).trim();
    if (body.sale_banner !== undefined) patchPayload.sale_banner = body.sale_banner;

    let r = await supaFetch(env, "app_config?id=eq.production", {
      method: "PATCH",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify(patchPayload)
    });
    // Graceful fallback if user hasn't added sale_banner column yet
    if (!r.ok && patchPayload.sale_banner !== undefined) {
      delete patchPayload.sale_banner;
      r = await supaFetch(env, "app_config?id=eq.production", {
        method: "PATCH",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify(patchPayload)
      });
    }
    if (!r.ok) return jsonResp({ error: "Failed to update app_config", details: r.data }, 500);
    return jsonResp({ ok: true, config: Array.isArray(r.data) ? r.data[0] : r.data });
  }

  if (action === "issue_key") {
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || (email.includes("@") ? email.split("@")[0] : "Friend")).trim();
    const tier = String(body.tier || "ENTERPRISE").trim().toUpperCase();
    const expiresYyyymmdd = String(body.expires_yyyymmdd || "").trim();
    const amountInr = Number(body.amount_inr || 0);
    const sendEmailFlag = Boolean(body.send_email);
    const source = String(body.source || (expiresYyyymmdd ? "FRIEND_TEST" : "OWNER_ISSUED")).trim();

    if (!email || !email.includes("@")) return jsonResp({ error: "Valid email required" }, 400);
    const licenseKey = tier === "STARTER" ? "" : generateLicenseKey(env, email, tier, expiresYyyymmdd);
    const expiresIso = expiresYyyymmdd
      ? `${expiresYyyymmdd.slice(0, 4)}-${expiresYyyymmdd.slice(4, 6)}-${expiresYyyymmdd.slice(6, 8)}`
      : null;

    await supaFetch(env, "users?on_conflict=email", {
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

    let mailRes = { sent: false };
    if (sendEmailFlag && licenseKey) {
      mailRes = await sendLicenseEmail(env, { toEmail: email, toName: name, tier, licenseKey, expires: expiresIso || "" });
    }
    return jsonResp({ ok: true, email, tier, license_key: licenseKey, expires: expiresIso || "", email_sent: mailRes.sent });
  }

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

  if (action === "list_tickets") {
    const r = await supaFetch(env, "support_tickets?select=*&order=created_at.desc&limit=200");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Cloudflare." }, 500);
    return jsonResp({ ok: true, tickets: Array.isArray(r.data) ? r.data : [] });
  }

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

  return jsonResp({ error: "Unknown action" }, 400);
}
