import { onRequest as adminApi } from "./api/admin-api.js";
import { onRequest as aiExplain } from "./api/ai-explain.js";
import { onRequest as appConfig } from "./api/app-config.js";
import { onRequest as authSendOtp } from "./api/auth-send-otp.js";
import { onRequest as authVerifyOtp } from "./api/auth-verify-otp.js";
import { onRequest as marketSnapshot, refreshMarketSnapshot } from "./api/market-snapshot.js";
import { onRequest as razorpayWebhook } from "./api/razorpay-webhook.js";
import { onRequest as registerUser } from "./api/register-user.js";
import { onRequest as supportTicket } from "./api/support-ticket.js";
import { onRequest as verifyLicense } from "./api/verify-license.js";
import { onRequest as youtubeFeed } from "./api/youtube-feed.js";
import { jsonResp } from "./_shared.js";

const ROUTES = {
  "/api/admin-api": adminApi,
  "/api/ai-explain": aiExplain,
  "/api/app-config": appConfig,
  "/api/auth-send-otp": authSendOtp,
  "/api/auth-verify-otp": authVerifyOtp,
  "/api/market-snapshot": marketSnapshot,
  "/api/market/snapshot": marketSnapshot,
  "/api/razorpay-webhook": razorpayWebhook,
  "/api/register-user": registerUser,
  "/api/support-ticket": supportTicket,
  "/api/verify-license": verifyLicense,
  "/api/youtube-feed": youtubeFeed
};

// Routes that accept user email for signup, OTP, or trial registration
const EMAIL_GUARD_ROUTES = new Set([
  "/api/auth-send-otp",
  "/api/auth-verify-otp",
  "/api/register-user"
]);

// Built-in fallback list of common disposable/temp-mail domains
const FALLBACK_DISPOSABLE_DOMAINS = new Set([
  "uvorion.com", "mailinator.com", "guerrillamail.com", "guerrillamail.info",
  "guerrillamail.biz", "guerrillamail.de", "guerrillamail.net", "guerrillamail.org",
  "sharklasers.com", "grr.la", "pokemail.net", "spam4.me",
  "tempmail.com", "temp-mail.org", "temp-mail.io", "tempmailo.com",
  "10minutemail.com", "10minutemail.net", "minutemail.com",
  "yopmail.com", "yopmail.fr", "yopmail.net", "cool.fr.nf",
  "throwawaymail.com", "trashmail.com", "trashmail.me", "trashmail.net",
  "getnada.com", "nada.email", "dispostable.com", "maildrop.cc",
  "mohmal.com", "emailondeck.com", "fakeinbox.com", "mintemail.com",
  "tempinbox.com", "burnermail.io", "mailnesia.com", "mytemp.email",
  "inboxbear.com", "harakirimail.com", "jetable.org", "mailcatch.com"
]);

let cachedBlocklist = null;
let lastBlocklistFetchMs = 0;

async function getDisposableDomainSet() {
  const now = Date.now();
  if (cachedBlocklist && now - lastBlocklistFetchMs < 24 * 60 * 60 * 1000) {
    return cachedBlocklist;
  }
  try {
    const resp = await fetch(
      "https://disposable.github.io/disposable-email-domains/domains.json",
      { cf: { cacheTtl: 86400, cacheEverything: true } }
    );
    if (resp.ok) {
      const list = await resp.json();
      if (Array.isArray(list) && list.length > 0) {
        cachedBlocklist = new Set([...FALLBACK_DISPOSABLE_DOMAINS, ...list]);
        lastBlocklistFetchMs = now;
        return cachedBlocklist;
      }
    }
  } catch (_) {
    // Fall back to existing cache or built-in list on transient network error
  }
  return cachedBlocklist || FALLBACK_DISPOSABLE_DOMAINS;
}

async function hasValidMxRecord(domain) {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`,
      { headers: { Accept: "application/dns-json" } }
    );
    if (!res.ok) return true; // Fail open on transient DNS error
    const data = await res.json();
    return Array.isArray(data.Answer) && data.Answer.length > 0;
  } catch (_) {
    return true;
  }
}

async function validatePermanentEmail(rawEmail) {
  const email = String(rawEmail || "").trim().toLowerCase();
  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1] || !parts[1].includes(".")) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  const [localPart, domain] = parts;

  // Block '+' sub-addressing aliases (e.g., name+1@gmail.com) used to farm multiple trials
  if (localPart.includes("+")) {
    return {
      ok: false,
      error: "Email aliases using '+' are not allowed. Please use your primary email address."
    };
  }

  // Check exact domain and parent domains against disposable blocklist
  const blocklist = await getDisposableDomainSet();
  const labels = domain.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const candidate = labels.slice(i).join(".");
    if (blocklist.has(candidate)) {
      return {
        ok: false,
        error: "Temporary or disposable email addresses are not allowed. Please use a permanent personal or work email (e.g., Gmail, Outlook, Yahoo, iCloud, or company email)."
      };
    }
  }

  // Verify the domain has active mail servers (MX records)
  const mxOk = await hasValidMxRecord(domain);
  if (!mxOk) {
    return {
      ok: false,
      error: "This email domain cannot receive emails. Please check for typos and use a valid permanent email address."
    };
  }

  return { ok: true };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(refreshMarketSnapshot(env));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (pathname.startsWith("/api/")) {
      const handler = ROUTES[pathname];
      if (!handler) {
        return jsonResp({ error: "API route not found" }, 404);
      }

      // Enforce permanent-email guard before OTP / trial / registration handlers run
      if (request.method === "POST" && EMAIL_GUARD_ROUTES.has(pathname)) {
        try {
          const body = await request.clone().json();
          if (body && typeof body.email === "string") {
            const check = await validatePermanentEmail(body.email);
            if (!check.ok) {
              return jsonResp({ ok: false, error: check.error }, 400);
            }
          }
        } catch (_) {
          // Let downstream handler deal with malformed/non-JSON payloads
        }
      }

      try {
        return await handler({ request, env, ctx });
      } catch (err) {
        return jsonResp({ error: err?.message || "Internal server error" }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
};
