import { onRequest as adminApi } from "./api/admin-api.js";
import { onRequest as appConfig } from "./api/app-config.js";
import { onRequest as authSendOtp } from "./api/auth-send-otp.js";
import { onRequest as authVerifyOtp } from "./api/auth-verify-otp.js";
import { onRequest as razorpayWebhook } from "./api/razorpay-webhook.js";
import { onRequest as registerUser } from "./api/register-user.js";
import { onRequest as supportTicket } from "./api/support-ticket.js";
import { onRequest as verifyLicense } from "./api/verify-license.js";
import { onRequest as youtubeFeed } from "./api/youtube-feed.js";
import { jsonResp } from "./_shared.js";

const ROUTES = {
  "/api/admin-api": adminApi,
  "/api/app-config": appConfig,
  "/api/auth-send-otp": authSendOtp,
  "/api/auth-verify-otp": authVerifyOtp,
  "/api/razorpay-webhook": razorpayWebhook,
  "/api/register-user": registerUser,
  "/api/support-ticket": supportTicket,
  "/api/verify-license": verifyLicense,
  "/api/youtube-feed": youtubeFeed
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (pathname.startsWith("/api/")) {
      const handler = ROUTES[pathname];
      if (!handler) {
        return jsonResp({ error: "API route not found" }, 404);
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
