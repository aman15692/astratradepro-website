import { jsonResp, supaFetch, verifyLicenseCrypto } from "./_shared.mjs";

export default async (req) => {
  if (req.method === "OPTIONS") return jsonResp({ ok: true });
  if (req.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  let body;
  try { body = await req.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }

  const email = String(body.email || "").trim().toLowerCase();
  const licenseKey = String(body.license_key || "").trim().toUpperCase();
  if (!email || !licenseKey) return jsonResp({ valid: false, error: "Email and license key are required." }, 400);

  // Check Supabase revocation status if configured
  const dbRes = await supaFetch(`users?email=eq.${encodeURIComponent(email)}&select=status,tier,license_key,expires_at`);
  if (dbRes.ok && Array.isArray(dbRes.data) && dbRes.data.length > 0) {
    const row = dbRes.data[0];
    if (String(row.status || "").toLowerCase() === "revoked") {
      return jsonResp({ valid: false, revoked: true, error: "This license key has been revoked." });
    }
  }

  const ver = verifyLicenseCrypto(licenseKey, email);
  return jsonResp(ver, ver.valid ? 200 : 400);
};

export const config = { path: "/api/verify-license" };
