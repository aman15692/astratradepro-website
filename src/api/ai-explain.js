import { jsonResp } from "../_shared.js";

const SYSTEM_PROMPT =
  "You are Astra Co-Pilot, a concise white-box trading desk assistant for Indian retail traders. " +
  "Explain the provided live market/risk telemetry in 2-3 clear, plain-English sentences. " +
  "Never give buy/sell calls, never promise profits, and focus on risk discipline and why rules are waiting or protecting capital.";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });
  if (request.method !== "POST") return jsonResp({ ok: false, error: "POST only" }, 405);
  if (!env.AI) return jsonResp({ ok: false, error: "Workers AI binding not configured" }, 503);

  try {
    const body = await request.json();
    const cardId = String(body?.card_id || "why_no_signal").slice(0, 40);
    const ctx = body?.context || {};

    const userPrompt = `Task: ${cardId}\nAnonymous Desk Telemetry: ${JSON.stringify(ctx).slice(0, 900)}`;
    const aiResp = await env.AI.run("@cf/meta/llama-3.2-3b-instruct", {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ],
      max_tokens: 140,
      temperature: 0.2
    });

    const text = String(aiResp?.response || "").trim();
    if (!text) return jsonResp({ ok: false, error: "Empty AI reply" }, 502);
    return jsonResp({ ok: true, explanation: text }, 200, { "Cache-Control": "no-store" });
  } catch (err) {
    // When free 10,000 daily Neurons are hit, return 429 so the phone seamlessly uses On-Device Co-Pilot
    return jsonResp({ ok: false, error: "Free AI quota or network fallback" }, 429);
  }
}
