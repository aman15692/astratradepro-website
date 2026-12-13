import crypto from "node:crypto";
import { generateLicenseKey, jsonResp, sendLicenseEmail, supaFetch } from "./_shared.mjs";

function isAuthorized(req) {
  const expected = process.env.ADMIN_API_SECRET || "";
  const got = req.headers.get("x-admin-secret") || "";
  if (!expected || expected.length < 12 || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export default async (req) => {
  if (req.method === "OPTIONS") return jsonResp({ ok: true });
  if (!isAuthorized(req)) return jsonResp({ error: "Unauthorized" }, 401);

  let body = {};
  if (req.method === "POST") {
    try { body = await req.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }
  }
  const action = body.action || "list";

  if (action === "list") {
    const r = await supaFetch("users?select=*&order=updated_at.desc&limit=500");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Netlify." }, 500);
    return jsonResp({ ok: true, users: Array.isArray(r.data) ? r.data : [] });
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
    const licenseKey = tier === "STARTER" ? "" : generateLicenseKey(email, tier, expiresYyyymmdd);
    const expiresIso = expiresYyyymmdd
      ? `${expiresYyyymmdd.slice(0, 4)}-${expiresYyyymmdd.slice(4, 6)}-${expiresYyyymmdd.slice(6, 8)}`
      : null;

    await supaFetch("users?on_conflict=email", {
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
      mailRes = await sendLicenseEmail({ toEmail: email, toName: name, tier, licenseKey, expires: expiresIso || "" });
    }
    return jsonResp({ ok: true, email, tier, license_key: licenseKey, expires: expiresIso || "", email_sent: mailRes.sent });
  }

  if (action === "set_status") {
    const email = String(body.email || "").trim().toLowerCase();
    const status = String(body.status || "active").trim().toLowerCase();
    if (!email || !["active", "revoked"].includes(status)) return jsonResp({ error: "Invalid params" }, 400);
    await supaFetch(`users?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
    return jsonResp({ ok: true, email, status });
  }

  if (action === "list_tickets") {
    const r = await supaFetch("support_tickets?select=*&order=created_at.desc&limit=200");
    if (r.unconfigured) return jsonResp({ error: "Supabase env vars not set in Netlify." }, 500);
    return jsonResp({ ok: true, tickets: Array.isArray(r.data) ? r.data : [] });
  }

  if (action === "update_ticket") {
    const ticketId = String(body.ticket_id || "").trim();
    const status = String(body.status || "resolved").trim().toLowerCase();
    if (!ticketId || !["open", "in_progress", "resolved"].includes(status)) {
      return jsonResp({ error: "Invalid ticket params" }, 400);
    }
    await supaFetch(`support_tickets?ticket_id=eq.${encodeURIComponent(ticketId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
    return jsonResp({ ok: true, ticket_id: ticketId, status });
  }

  return jsonResp({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/admin-api" };
