import { jsonResp } from "../_shared.js";

const DESK_SYSTEM_PROMPT =
  "You are Astra Co-Pilot, a concise white-box trading desk assistant for Indian retail traders. " +
  "Explain the provided live market/risk telemetry in 2-3 clear, plain-English sentences. " +
  "Never give buy/sell calls, never promise profits, and focus on risk discipline and why rules are waiting or protecting capital.";

const POSITION_SYSTEM_PROMPT =
  "You are Astra Active-Trade Risk Monitor for Indian NSE F&O traders. " +
  "Given live open-position telemetry (entry, LTP, SL, peak, drawdown, 5m/15m trend, VWAP, hold minutes, rupee cap), " +
  "reply with ONE crisp, actionable 1-sentence risk verdict starting with HOLD, TRAIL SL, BOOK PARTIAL, or CUT EARLY. " +
  "Never promise profits; prioritize protecting capital and respecting the rupee risk cap.";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  if (request.method !== "POST") return jsonResp({ ok: false, error: "POST only" }, 405);
  if (!env.AI) return jsonResp({ ok: false, error: "Workers AI binding not configured" }, 503);

  try {
    const body = await request.json();
    const cardId = String(body?.card_id || "why_no_signal").slice(0, 48);
    const ctx = body?.context || {};
    const isPositionCheck = cardId === "position_health" || cardId === "active_trade_verdict";

    const systemPrompt = isPositionCheck ? POSITION_SYSTEM_PROMPT : DESK_SYSTEM_PROMPT;
    const userPrompt = isPositionCheck
      ? `Active Position Telemetry: ${JSON.stringify(ctx).slice(0, 900)}`
      : `Task: ${cardId}\nAnonymous Desk Telemetry: ${JSON.stringify(ctx).slice(0, 900)}`;

    const aiResp = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      max_tokens: isPositionCheck ? 65 : 140,
      temperature: 0.15
    });

    const text = String(aiResp?.response || "").trim();
    if (!text) return jsonResp({ ok: false, error: "Empty AI reply" }, 502);

    return jsonResp(
      {
        ok: true,
        card_id: cardId,
        model: "llama-3.1-8b-instruct-fast",
        explanation: text
      },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    return jsonResp(
      {
        ok: false,
        error: "Free AI quota or network fallback",
        detail: String(err?.message || err).slice(0, 220)
      },
      429
    );
  }
}
