import { jsonResp, supaFetch } from "./_shared.mjs";

export default async (req) => {
  if (req.method === "OPTIONS") return jsonResp({ ok: true });
  if (req.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  let body;
  try { body = await req.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }

  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || (email.includes("@") ? email.split("@")[0] : "Trader")).trim().slice(0, 64);
  const source = String(body.source || "WEBSITE").trim().slice(0, 32);
  if (!email || !email.includes("@")) return jsonResp({ error: "Valid email required" }, 400);

  // Never downgrade an existing PRO/ENTERPRISE user back to STARTER
  const existing = await supaFetch(`users?email=eq.${encodeURIComponent(email)}&select=email,tier,status`);
  if (existing.unconfigured) return jsonResp({ ok: true, stored: false });

  if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
    await supaFetch(`users?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify({ name, last_seen_at: new Date().toISOString() })
    });
    return jsonResp({ ok: true, stored: true, existing: true });
  }

  await supaFetch("users", {
    method: "POST",
    headers: { "Prefer": "return=minimal" },
    body: JSON.stringify({
      email,
      name,
      tier: "STARTER",
      license_key: "",
      amount_inr: 0,
      status: "active",
      source,
      last_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
  });
  return jsonResp({ ok: true, stored: true, existing: false });
};

export const config = { path: "/api/register-user" };
