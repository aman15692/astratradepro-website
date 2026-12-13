import { jsonResp, supaFetch } from "../_shared.js";

const FALLBACK_CONFIG = {
  app_min_version: "12.5",
  app_latest_version: "12.6",
  apk_download_url: "https://github.com/aman15692/astratradepro-releases/releases/latest/download/AstraTrade-Pro.apk",
  billing_notice:
    "AstraTrade Pro is self-directed technical analytics, charting, backtesting & risk-discipline software. Not a SEBI-registered Investment Adviser (RIA), Research Analyst (RA), or Stock Broker.",
  plans: [
    {
      tier: "STARTER",
      badge: "PAPER MODE",
      name: "Starter",
      billing_cycle: "free",
      billing_label: "Free Forever",
      duration_days: null,
      price_inr: 0,
      max_brokers: 0,
      checkout_url: null,
      desc: "Paper Mode only — test charts, 6-TF radar & 4 core indices risk-free"
    },
    {
      tier: "PRO",
      badge: "ESSENTIAL LIVE",
      name: "Pro Trader",
      billing_cycle: "monthly",
      billing_label: "Monthly Plan (30 Days)",
      duration_days: 30,
      price_inr: 399,
      max_brokers: 1,
      checkout_url: "https://pages.razorpay.com/pl_UBSUhST1lm8lYZ/view",
      desc: "Essential Live Tier — 1 broker + Core Index F&O single-leg + Auto Broker SL"
    },
    {
      tier: "ENTERPRISE",
      badge: "ALL FEATURES",
      name: "Enterprise Desk",
      billing_cycle: "monthly",
      billing_label: "Monthly Plan (30 Days)",
      duration_days: 30,
      price_inr: 599,
      max_brokers: 5,
      checkout_url: "https://pages.razorpay.com/pl_UBSXdFcQnKa4aN/view",
      desc: "All Institutional Features — All Indian Markets, 5 Brokers, Screener, Time Machine, Strategy Lab, Hedged Spreads, GTT OCO & Journal"
    }
  ]
};

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  const cacheHdr = { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" };

  try {
    const r = await supaFetch(
      env,
      "app_config?id=eq.production&select=app_min_version,app_latest_version,apk_download_url,billing_notice,plans,updated_at"
    );
    if (r.ok && Array.isArray(r.data) && r.data.length > 0) {
      return jsonResp({ ok: true, source: "supabase", ...r.data[0] }, 200, cacheHdr);
    }
  } catch {}

  return jsonResp({ ok: true, source: "fallback", ...FALLBACK_CONFIG }, 200, cacheHdr);
}
