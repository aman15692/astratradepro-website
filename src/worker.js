import { onRequest as adminApi } from "./api/admin-api.js";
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

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(refreshMarketSnapshot(env));
  },

  async fetch(request, env, ctx) {
    // ...keep your exact existing fetch() body unchanged...
  }
};
