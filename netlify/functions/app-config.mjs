import { jsonResp, supaFetch } from "./_shared.mjs";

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
      billing_cycle: "lifetime",
      billing_label: "One-Time Lifetime",
      duration_days: null,
      price_inr: 1499,
      max_brokers: 1,
      checkout_url: "https://rzp.io/rzp/abXcK9LI",
      desc: "Essential Live Tier — 1 broker + Core Index F&O single-leg + Auto Broker SL"
    },
    {
      tier: "ENTERPRISE",
      badge: "ALL FEATURES",
      name: "Enterprise Desk",
      billing_cycle: "lifetime",
      billing_label: "One-Time Lifetime",
      duration_days: null,
      price_inr: 3999,
      max_brokers: 5,
      checkout_url: "https://rzp.io/rzp/8pf2igJb",
      desc: "All Institutional Features — All Indian Markets, 5 Brokers, Screener, Time Machine, Strategy Lab, Hedged Spreads, GTT OCO & Journal"
    }
  ]
};

export default async (req) => {
  if (req.method === "OPTIONS") return jsonResp({ ok: true });
  const cacheHdr = { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" };

  try {
    const r = await supaFetch(
      "app_config?id=eq.production&select=app_min_version,app_latest_version,apk_download_url,billing_notice,plans,updated_at"
    );
    if (r.ok && Array.isArray(r.data) && r.data.length > 0) {
      return jsonResp({ ok: true, source: "supabase", ...r.data[0] }, 200, cacheHdr);
    }
  } catch {}

  return jsonResp({ ok: true, source: "fallback", ...FALLBACK_CONFIG }, 200, cacheHdr);
};

export const config = { path: "/api/app-config" };
