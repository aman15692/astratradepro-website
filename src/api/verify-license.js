import { jsonResp, supaFetch, verifyLicenseCrypto } from "../_shared.js";

function getServerDateIst() {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10).replace(/-/g, "");
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  if (request.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  let body;
  try { body = await request.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }

  const server_date_ist = getServerDateIst();
  const email = String(body.email || "").trim().toLowerCase();
  const licenseKey = String(body.license_key || "").trim().toUpperCase();
  if (!email || !licenseKey) return jsonResp({ valid: false, server_date_ist, error: "Email and license key are required." }, 400);

  const dbRes = await supaFetch(env, `users?email=eq.${encodeURIComponent(email)}&select=status,tier,license_key,expires_at`);
  if (dbRes.ok && Array.isArray(dbRes.data) && dbRes.data.length > 0) {
    const row = dbRes.data[0];
    if (String(row.status || "").toLowerCase() === "revoked") {
      return jsonResp({ valid: false, revoked: true, server_date_ist, error: "This license key has been revoked." });
    }
  }

  const ver = verifyLicenseCrypto(env, licenseKey, email);
  return jsonResp({ ...ver, server_date_ist }, ver.valid ? 200 : 400);
}
