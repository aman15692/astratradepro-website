(() => {
  const IOS_URL = "https://ios.astratradepro.in";
  const ANSWERS = [
    {
      keys: ["ios", "iphone", "ipad", "safari", "pwa", "home screen"],
      text: `Open ${IOS_URL} in Safari, verify your 6-digit Email OTP, then tap Share → Add to Home Screen. Note that the iOS shell currently focuses on auth & 1-click manual review rather than full Android background-scanner parity.`
    },
    {
      keys: ["otp", "code", "login", "email", "sign in"],
      text: `Enter your email on ${IOS_URL}, click Send 6-Digit Code, and check Spam/Promotions if it takes a moment. Your trial/account state stays tied to astratradepro.in.`
    },
    {
      keys: ["price", "cost", "free", "card", "trial"],
      text: `iOS PWA access via ${IOS_URL} is ₹0/month with no credit card required to sign in.`
    },
    {
      keys: ["kite", "callback", "redirect", "broker", "oauth"],
      text: `Where HTTPS callbacks are supported, use ${IOS_URL}/kite/callback.`
    },
    {
      keys: ["android", "apk", "12.14"],
      text: `Android APK v12.14 remains unchanged; see /guide.html for side-by-side usage steps.`
    }
  ];

  const reply = (q) => {
    const s = (q || "").toLowerCase();
    const hit = ANSWERS.find((a) => a.keys.some((k) => s.includes(k)));
    return hit
      ? hit.text
      : `For setup steps, visit /guide.html or open ${IOS_URL} in Safari. Ask me about iOS install, OTP login, pricing, or broker callbacks.`;
  };

  window.AstraSupportBot = { reply, iosUrl: IOS_URL };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  function mount() {
    if (document.getElementById("astra-support-fab")) return;
    const btn = document.createElement("button");
    btn.id = "astra-support-fab";
    btn.type = "button";
    btn.textContent = "iOS & Setup Help";
    Object.assign(btn.style, {
      position: "fixed", right: "18px", bottom: "18px", zIndex: "9999",
      padding: "10px 14px", borderRadius: "999px", border: "1px solid #2b4c7e",
      background: "#0e1525", color: "#eef2ff", fontWeight: "600", cursor: "pointer"
    });

    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "fixed", right: "18px", bottom: "64px", width: "310px", maxWidth: "calc(100vw - 36px)",
      zIndex: "9999", display: "none", background: "#0e1525", color: "#eef2ff",
      border: "1px solid #2b4c7e", borderRadius: "12px", padding: "14px", fontSize: "13px"
    });
    box.innerHTML = `
      <div style="font-weight:700;margin-bottom:8px;">AstraTrade Pro Help</div>
      <div id="astra-bot-out" style="color:#b8c7e8;margin-bottom:10px;line-height:1.45;">${reply("ios")}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" data-q="otp" style="padding:5px 8px;border-radius:6px;border:1px solid #2b4c7e;background:#15223d;color:#eef2ff;cursor:pointer;">OTP Help</button>
        <button type="button" data-q="callback" style="padding:5px 8px;border-radius:6px;border:1px solid #2b4c7e;background:#15223d;color:#eef2ff;cursor:pointer;">Callback URL</button>
        <button type="button" data-q="android" style="padding:5px 8px;border-radius:6px;border:1px solid #2b4c7e;background:#15223d;color:#eef2ff;cursor:pointer;">Android v12.14</button>
      </div>`;

    btn.addEventListener("click", () => {
      box.style.display = box.style.display === "none" ? "block" : "none";
    });
    box.querySelectorAll("button[data-q]").forEach((b) => {
      b.addEventListener("click", () => {
        box.querySelector("#astra-bot-out").textContent = reply(b.dataset.q);
      });
    });

    document.body.append(btn, box);
  }
})();
