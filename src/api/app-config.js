import { jsonResp, supaFetch } from "../_shared.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  const cacheHdr = { "Cache-Control": "public, max-age=60, stale-while-revalidate=30" };

  try {
    const r = await supaFetch(env, "app_config?id=eq.production&select=*");
    if (r.ok && Array.isArray(r.data) && r.data.length > 0) {
      const row = r.data[0];
      return jsonResp({
        ok: true,
        source: "supabase",
        app_min_version: row.app_min_version || "12.5",
        app_latest_version: row.app_latest_version || "12.6",
        apk_download_url: row.apk_download_url || "https://github.com/aman15692/astratradepro-releases/releases/latest/download/AstraTrade-Pro.apk",
        billing_notice: row.billing_notice || "",
        sale_banner: row.sale_banner || null,
        plans: Array.isArray(row.plans) ? row.plans : [],
        updated_at: row.updated_at || null
      }, 200, cacheHdr);
    }
    return jsonResp({
      ok: false,
      source: "supabase_error",
      error: "app_config production row not found or Supabase env vars not configured."
    }, 503, { "Cache-Control": "no-store" });
  } catch (err) {
    return jsonResp({
      ok: false,
      source: "error",
      error: err?.message || "Failed to load live configuration."
    }, 503, { "Cache-Control": "no-store" });
  }
}
