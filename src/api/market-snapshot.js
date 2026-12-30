import { jsonResp } from "../_shared.js";

const NSE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept": "application/json,text/plain,*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://www.nseindia.com/"
};

async function getNseCookieHeader() {
  try {
    const homeRes = await fetch("https://www.nseindia.com/", {
      headers: {
        "User-Agent": NSE_HEADERS["User-Agent"],
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    const rawCookies = typeof homeRes.headers.getSetCookie === "function"
      ? homeRes.headers.getSetCookie()
      : (homeRes.headers.get("set-cookie") || "").split(/,(?=[^;]+=)/);
    return rawCookies
      .map((c) => c.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");
  } catch (_) {
    return "";
  }
}

async function fetchYahooSingle(ticker) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta || {};
    const lp = Number(meta.regularMarketPrice || 0);
    const pc = Number(meta.chartPreviousClose || meta.previousClose || 0);
    if (lp <= 0) return null;
    const chg = pc > 0 ? Number((((lp - pc) / pc) * 100).toFixed(2)) : 0;
    return { ltp: Number(lp.toFixed(2)), change_pct: chg };
  } catch (_) {
    return null;
  }
}

export async function refreshMarketSnapshot(env) {
  const snapshot = {
    ok: true,
    updated_at: Date.now(),
    updated_ist: new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 19) + " IST",
    quotes: {}
  };

  const cookie = await getNseCookieHeader();
  const hdrs = cookie ? { ...NSE_HEADERS, Cookie: cookie } : NSE_HEADERS;

  // 1. NIFTY 500 + NIFTY 50 + NIFTY BANK constituents (Top Movers, Under ₹100 & 6-sector Heatmaps)
  for (const idx of ["NIFTY 500", "NIFTY 50", "NIFTY BANK"]) {
    try {
      const url = `https://www.nseindia.com/api/equity-stockIndices?index=${encodeURIComponent(idx)}`;
      const res = await fetch(url, { headers: hdrs });
      if (!res.ok) continue;
      const json = await res.json();
      for (const row of (json?.data || [])) {
        const sym = String(row?.symbol || "").trim().toUpperCase();
        const lp = Number(row?.lastPrice || 0);
        if (sym && !sym.includes(" ") && lp > 0) {
          snapshot.quotes[sym] = {
            ltp: Number(lp.toFixed(2)),
            change_pct: Number(Number(row?.pChange || 0).toFixed(2))
          };
        }
      }
    } catch (_) {}
  }

  // 2. Major Indian Indices & India VIX
  try {
    const idxRes = await fetch("https://www.nseindia.com/api/allIndices", { headers: hdrs });
    if (idxRes.ok) {
      const idxJson = await idxRes.json();
      const idxMap = {
        "NIFTY 50": "NIFTY",
        "NIFTY BANK": "BANKNIFTY",
        "NIFTY FINANCIAL SERVICES": "FINNIFTY",
        "NIFTY MIDCAP SELECT": "MIDCPNIFTY",
        "INDIA VIX": "INDIAVIX"
      };
      for (const row of (idxJson?.data || [])) {
        const mapped = idxMap[String(row?.index || "").trim().toUpperCase()];
        const lp = Number(row?.last || 0);
        if (mapped && lp > 0) {
          snapshot.quotes[mapped] = {
            ltp: Number(lp.toFixed(2)),
            change_pct: Number(Number(row?.percentChange || 0).toFixed(2))
          };
        }
      }
    }
  } catch (_) {}

  // 3. SENSEX, US Indices & MCX / Global Cues
  const globalMap = [
    ["SENSEX", "^BSESN"],
    ["SPX", "^GSPC"],
    ["NASDAQ", "^IXIC"],
    ["GOLD", "GC=F"],
    ["CRUDEOIL", "BZ=F"],
    ["USDINR", "INR=X"]
  ];
  await Promise.all(
    globalMap.map(async ([key, ticker]) => {
      const q = await fetchYahooSingle(ticker);
      if (q) snapshot.quotes[key] = q;
    })
  );

  // Only overwrite KV when a valid batch succeeds so stale last-close data stays intact on transient blocks
  if (Object.keys(snapshot.quotes).length > 20 && env.MARKET_CACHE) {
    await env.MARKET_CACHE.put("nse_snapshot_v1", JSON.stringify(snapshot));
  }
  return snapshot;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });

  const url = new URL(request.url);
  if (request.method === "POST" && url.searchParams.get("refresh") === "1") {
    const fresh = await refreshMarketSnapshot(env);
    return jsonResp(
      { ok: true, count: Object.keys(fresh.quotes).length, updated_ist: fresh.updated_ist },
      200,
      { "Cache-Control": "no-store" }
    );
  }

  let cached = null;
  if (env.MARKET_CACHE) {
    try {
      const raw = await env.MARKET_CACHE.get("nse_snapshot_v1");
      if (raw) cached = JSON.parse(raw);
    } catch (_) {}
  }

  if (!cached || !cached.quotes || Object.keys(cached.quotes).length === 0) {
    cached = await refreshMarketSnapshot(env);
  }

  return jsonResp(cached, 200, {
    "Cache-Control": "public, max-age=15, stale-while-revalidate=30"
  });
}
