import { jsonResp } from "../_shared.js";

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function parseYouTubeAtomFeed(xmlText, channelId) {
  const videos = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let m;
  while ((m = entryRegex.exec(xmlText)) !== null) {
    const block = m[1];
    const idMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/i);
    const linkMatch = block.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/i);
    if (!idMatch) continue;
    const videoId = idMatch[1].trim();
    const link = linkMatch ? linkMatch[1].trim() : `https://www.youtube.com/watch?v=${videoId}`;
    const isShort = link.includes("/shorts/");
    videos.push({
      id: videoId,
      title: decodeXmlEntities(titleMatch ? titleMatch[1].trim() : "AstraTrade Pro Video"),
      published: pubMatch ? pubMatch[1].trim() : "",
      link,
      is_short: isShort,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    });
  }
  return {
    channel_id: channelId,
    channel_url: `https://www.youtube.com/channel/${channelId}`,
    videos
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return jsonResp({ ok: true });

  const url = new URL(request.url);
  const queryCid = (url.searchParams.get("channel_id") || "").trim();
  const envCid = String(env.YOUTUBE_CHANNEL_ID || "").trim();
  const channelId = /^UC[A-Za-z0-9_-]{20,30}$/.test(queryCid)
    ? queryCid
    : (/^UC[A-Za-z0-9_-]{20,30}$/.test(envCid) ? envCid : "");

  if (!channelId) {
    return jsonResp(
      {
        ok: true,
        configured: false,
        channel_url: "",
        videos: []
      },
      200,
      { "Cache-Control": "public, max-age=120" }
    );
  }

  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  try {
    const res = await fetch(feedUrl, {
      headers: {
        "User-Agent": "AstraTradePro-Site/12.14",
        "Accept": "application/atom+xml, application/xml, text/xml"
      },
      cf: { cacheTtl: 900, cacheEverything: true }
    });
    if (!res.ok) {
      return jsonResp(
        { ok: false, configured: true, error: `YouTube feed returned HTTP ${res.status}`, videos: [] },
        200,
        { "Cache-Control": "public, max-age=120" }
      );
    }
    const xml = await res.text();
    const parsed = parseYouTubeAtomFeed(xml, channelId);
    return jsonResp(
      { ok: true, configured: true, ...parsed },
      200,
      { "Cache-Control": "public, max-age=900, stale-while-revalidate=300" }
    );
  } catch (err) {
    return jsonResp(
      { ok: false, configured: true, error: err?.message || "Failed to fetch YouTube feed", videos: [] },
      200,
      { "Cache-Control": "no-store" }
    );
  }
}
