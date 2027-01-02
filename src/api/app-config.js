import { extractSignupTrialConfig, jsonResp, supaFetch } from "../_shared.js";

function getServerIstClock() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const iso = ist.toISOString().slice(0, 10);
  return {
    server_date_ist: iso.replace(/-/g, ""),
    server_date_iso: iso,
    server_time_utc: now.toISOString()
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  const cacheHdr = { "Cache-Control": "public, max-age=60, stale-while-revalidate=30" };
  const clock = getServerIstClock();

  try {
    const r = await supaFetch(env, "app_config?id=eq.production&select=*");
    if (r.ok && Array.isArray(r.data) && r.data.length > 0) {
      const row = r.data[0];
      const signup_trial = extractSignupTrialConfig(row);
      const storeLinks = (row.sale_banner && typeof row.sale_banner === "object" && row.sale_banner.store_links && typeof row.sale_banner.store_links === "object")
        ? row.sale_banner.store_links
        : {};
      return jsonResp({
        ok: true,
        source: "supabase",
        ...clock,
        app_min_version: row.app_min_version || "12.5",
        app_latest_version: row.app_latest_version || "12.17",
        apk_download_url: row.apk_download_url || "https://github.com/aman15692/astratradepro-releases/releases/latest/download/AstraTrade-Pro.apk",
        phonepe_store_url: row.phonepe_store_url || storeLinks.phonepe_store_url || "",
        uptodown_store_url: row.uptodown_store_url || storeLinks.uptodown_store_url || "",
        billing_notice: row.billing_notice || "",
        sale_banner: row.sale_banner || null,
        signup_trial,
        plans: Array.isArray(row.plans) ? row.plans : [],
        updated_at: row.updated_at || null
      }, 200, cacheHdr);
    }
    return jsonResp({
      ok: false,
      source: "supabase_error",
      ...clock,
      error: "app_config production row not found or Supabase env vars not configured."
    }, 503, { "Cache-Control": "no-store" });
  } catch (err) {
    return jsonResp({
      ok: false,
      source: "error",
      ...clock,
      error: err?.message || "Failed to load live configuration."
    }, 503, { "Cache-Control": "no-store" });
  }
}
