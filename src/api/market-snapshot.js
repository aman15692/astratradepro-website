import { jsonResp } from "../_shared.js";

const NSE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept": "application/json,text/plain,*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://www.nseindia.com/"
};

// Complete NSE pool: Nifty 50, Bank Nifty, Fin Nifty, IT, Auto, Midcap & 25+ Under-₹100 movers
const NSE_EQUITY_POOL = [
  "RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "INFY", "SBIN", "BHARTIARTL", "ITC",
  "LT", "BAJFINANCE", "KOTAKBANK", "AXISBANK", "HINDUNILVR", "SUNPHARMA", "MARUTI",
  "NTPC", "TMPV", "TITAN", "ULTRACEMCO", "WIPRO", "HCLTECH", "TECHM", "POWERGRID",
  "ONGC", "COALINDIA", "TATASTEEL", "JSWSTEEL", "ADANIENT", "ADANIPORTS", "M&M",
  "BAJAJFINSV", "ASIANPAINT", "DRREDDY", "CIPLA", "APOLLOHOSP", "DIVISLAB", "EICHERMOT",
  "HEROMOTOCO", "INDUSINDBK", "BANKBARODA", "PNB", "CANBK", "FEDERALBNK", "IDFCFIRSTB",
  "AUBANK", "SHRIRAMFIN", "CHOLAFIN", "SBILIFE", "PFC", "RECLTD", "BEL", "HAL",
  "TVSMOTOR", "BAJAJ-AUTO", "GRASIM", "HDFCLIFE", "ICICIPRULI", "MUTHOOTFIN", "LTIM", "PERSISTENT",
  "SUZLON", "YESBANK", "IDEA", "IRFC", "RVNL", "NHPC", "SJVN", "UCOBANK",
  "CENTRALBK", "IOB", "MAHABANK", "JPPOWER", "GTLINFRA", "NBCC", "SOUTHBANK", "GMRINFRA",
  "TRIDENT", "RPOWER", "RENUKA", "HFCL", "IDBI", "UNIONBANK", "MMTC", "HUDCO", "IREDA"
];

const GLOBAL_TICKERS = [
  ["NIFTY", "^NSEI"],
  ["BANKNIFTY", "^NSEBANK"],
  ["SENSEX", "^BSESN"],
  ["INDIAVIX", "^INDIAVIX"],
  ["SPX", "^GSPC"],
  ["NASDAQ", "^IXIC"],
  ["GOLD", "GC=F"],
  ["CRUDEOIL", "BZ=F"],
  ["USDINR", "INR=X"],
  ["AAPL", "AAPL"],
  ["NVDA", "NVDA"],
  ["TSLA", "TSLA"],
  ["MSFT", "MSFT"],
  ["AMZN", "AMZN"],
  ["META", "META"],
  ["GOOG", "GOOG"],
  ["NFLX", "NFLX"]
];

async function fetchYahooBatch(tickers, keyMap) {
  const out = {};
  for (let i = 0; i < tickers.length; i += 45) {
    const chunk = tickers.slice(i, i + 45);
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(chunk.join(","))}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
      });
      if (!res.ok) continue;
      const data = await res.json();
      for (const row of (data?.quoteResponse?.result || [])) {
        const symRaw = String(row?.symbol || "");
        const mapped = keyMap[symRaw] || symRaw.replace(/\.NS$/i, "").toUpperCase();
        const lp = Number(row?.regularMarketPrice || 0);
        if (mapped && lp > 0) {
          out[mapped] = {
            ltp: Number(lp.toFixed(2)),
            change_pct: Number(Number(row?.regularMarketChangePercent || 0).toFixed(2))
          };
        }
      }
    } catch (_) {}
  }
  return out;
}

export async function refreshMarketSnapshot(env) {
  const snapshot = {
    ok: true,
    updated_at: Date.now(),
    updated_ist: new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 19) + " IST",
    quotes: {}
  };

  // 1. Single-call NSE allIndices for exact Indian Index & VIX values
  try {
    const idxRes = await fetch("https://www.nseindia.com/api/allIndices", { headers: NSE_HEADERS });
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

  // 2. Batched Yahoo multi-symbol fetch (3 subrequests total for 100+ NSE stocks, SENSEX, US & MCX!)
  const keyMap = {};
  const allTickers = [];
  for (const [k, tk] of GLOBAL_TICKERS) {
    if (!snapshot.quotes[k]) {
      keyMap[tk] = k;
      allTickers.push(tk);
    }
  }
  for (const sym of NSE_EQUITY_POOL) {
    const tk = `${sym}.NS`;
    keyMap[tk] = sym;
    allTickers.push(tk);
  }
  const batchQuotes = await fetchYahooBatch(allTickers, keyMap);
  Object.assign(snapshot.quotes, batchQuotes);

  if (Object.keys(snapshot.quotes).length >= 15 && env.MARKET_CACHE) {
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

  if (!cached || !cached.quotes || Object.keys(cached.quotes).length < 40) {
    cached = await refreshMarketSnapshot(env);
  }

  return jsonResp(cached, 200, {
    "Cache-Control": "public, max-age=15, stale-while-revalidate=30"
  });
}
