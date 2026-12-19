/* AstraTrade Pro — Free ₹0 AI Support Assistant & Live Ticket Desk
 * Instant knowledge-base resolutions for Sign Up/In, License Keys, All 9 Brokers,
 * Android APK Setup, Razorpay Billing & SEBI 2026 Rules + Live Ticket Creation (/api/support-ticket).
 */
(function () {
  if (window.__ASTRA_BOT_LOADED) return;
  window.__ASTRA_BOT_LOADED = true;

  const EMAILS = {
    activation: "activation@astratradepro.in",
    support: "support@astratradepro.in",
    billing: "billing@astratradepro.in",
    contact: "contact@astratradepro.in",
    admin: "admin@astratradepro.in"
  };

  const KB = [
    {
      id: "signup_signin",
      tags: ["sign up", "signup", "sign in", "signin", "login", "log in", "account", "register", "password", "forgot", "locked", "browser", "no account found"],
      title: "Sign Up, Sign In & Account Help",
      reply:
        "AstraTrade Pro uses <b>Zero-Knowledge Local Security</b> (PBKDF2-SHA256) so we never store your password on external servers:<br/><br/>" +
        "1. <b>First time on a browser or phone?</b> Tap <b>Sign Up</b> (not Sign In) with your Name, Email & 8+ char password.<br/>" +
        "2. <b>Website vs Android APK:</b> Your website browser account and Android APK account are stored locally on each device. Simply sign up with the <b>same email address</b> in both, and paste your license key to sync your tier!<br/>" +
        "3. <b>Locked out or forgot password?</b> Wait 15 mins after 5 failed attempts, or use <b>Zero-Trace Wipe</b> (Android) / clear site data (Web) and Sign Up fresh using the same email + your license key from <code>activation@astratradepro.in</code>.",
      link: { text: "Open Full Account Guide", href: "/guide.html#getting-started" }
    },
    {
      id: "license_key",
      tags: ["license", "key", "activate", "activation", "email not received", "didn't receive", "didnt receive", "invalid key", "expired", "resend", "atrd-", "new phone", "transfer"],
      title: "License Key & Activation Help",
      reply:
        "Your license key (<code>ATRD-PRO-...</code> or <code>ATRD-ENT-...</code>) is cryptographically bound to the <b>exact email</b> used at Razorpay checkout:<br/><br/>" +
        "• <b>Didn't get your email?</b> Check Spam/Promotions for <code>activation@astratradepro.in</code> (arrives within 30 seconds of payment).<br/>" +
        "• <b>'Invalid license key for this email'?</b> Confirm you typed the exact same email address in lowercase with no trailing spaces.<br/>" +
        "• <b>Moving to a new phone?</b> Install the APK on the new phone, Sign Up with the same email, and paste the same key from your activation email.<br/>" +
        "• Still missing your key? Tap <b>Raise Support Ticket</b> below with your Razorpay Payment ID!",
      link: { text: "Activation Walkthrough", href: "/guide.html#getting-started" }
    },
    {
      id: "zerodha",
      tags: ["zerodha", "kite", "callback", "request_token", "redirect", "2fa", "ip whitelist", "kite connect"],
      title: "Connecting Zerodha Kite Connect",
      reply:
        "<b>Zerodha Kite 4-Step Setup:</b><br/>" +
        "1. Go to <code>developers.kite.trade</code> → Create App and set Redirect URL to:<br/><code>http://127.0.0.1:8765/kite/callback</code> (HTTPS-capable apps: <code>https://ios.astratradepro.in/kite/callback</code>)<br/>" +
        "2. Whitelist your <b>Detected Public IP</b> (shown inside Broker Vault) under Kite Profile → IP Whitelist.<br/>" +
        "3. Inside Android App → <b>Broker Vault</b> → select <b>Zerodha Kite</b>, enter API Key & API Secret, tap <b>Open 2FA Login</b>.<br/>" +
        "4. Complete Kite 2FA — the app auto-captures <code>request_token</code> and encrypts your daily token locally.",
      link: { text: "All 9 Broker Guides", href: "/guide.html#brokers" }
    },
    {
      id: "other_brokers",
      tags: ["broker", "upstox", "dhan", "angel", "angelone", "totp", "mpin", "groww", "5paisa", "sahi", "fyers", "webhook", "kotak", "alice", "shoonya", "multi broker", "5 broker"],
      title: "Connecting Upstox, Dhan, Angel One, Groww, Fyers & Others",
      reply:
        "AstraTrade Pro supports <b>9 Indian Broker Platforms</b> (1 broker on Pro Trader, up to 5 on Enterprise Desk):<br/>" +
        "• <b>Zerodha / Upstox / Fyers / 5paisa:</b> OAuth 2FA with Redirect URL <code>http://127.0.0.1:8765/kite/callback</code>.<br/>" +
        "• <b>Angel One SmartAPI:</b> Enter SmartAPI Key, Client Code, 4-digit MPIN & 6-digit Authenticator TOTP.<br/>" +
        "• <b>Dhan (DhanHQ v2) / Groww / Sahi:</b> Generate your daily Access Token / Bearer JWT from your broker portal and paste it in Broker Vault.<br/>" +
        "• <b>Other Brokers (Kotak, Alice Blue, Shoonya):</b> Use the Enterprise <b>Custom Webhook Bridge</b>.",
      link: { text: "Step-by-Step Guide for All 9 Brokers", href: "/guide.html#brokers" }
    },
    {
      id: "daily_logout",
      tags: ["logout", "logged out", "6 am", "session expired", "update", "vanished", "disconnected", "offline", "token expired"],
      title: "Why Did My Broker Disconnect?",
      reply:
        "Under SEBI & NSE regulations, every Indian stockbroker forcibly expires API sessions once daily (for example, Zerodha Kite expires tokens at <b>6:00 AM IST</b>).<br/><br/>" +
        "• Your saved API Key & Secret remain safely encrypted inside your local Vault.<br/>" +
        "• Each trading morning, just open <b>Broker Vault</b> and tap <b>Open 2FA Login</b> (or paste your new daily token / TOTP) to reconnect in 10 seconds.<br/>" +
        "• Your Vault is only erased if you tap <b>Logout & Scrub</b> or <b>Zero-Trace Wipe</b>.",
      link: { text: "Troubleshooting FAQ", href: "/guide.html#troubleshooting" }
    },
    {
      id: "ios_iphone",
      tags: ["ios", "iphone", "ipad", "apple", "safari", "app store", "testflight", "mac", "pwa"],
      title: "iPhone / iPad (iOS) Safari PWA Access",
      reply:
        "iPhone &amp; iPad users can access AstraTrade Pro via the <b>Safari PWA shell</b> at <code>https://ios.astratradepro.in</code> (₹0/month, no credit card required):<br/><br/>" +
        "1. Open <code>https://ios.astratradepro.in</code> in <b>Safari</b> and verify your 6-digit Email OTP.<br/>" +
        "2. Tap <b>Share (↑) &rarr; Add to Home Screen &rarr; Add</b> for standalone launch.<br/>" +
        "3. <b>Scope:</b> Currently provides auth &amp; 1-click manual review (Android APK <code>v12.14</code> keeps the full local engine &amp; background scanner).",
      link: { text: "Open iOS Usage Guide", href: "/guide.html#ios-pwa" }
    },
    {
      id: "apk_install",
      tags: ["apk", "download", "android", "install", "unknown sources", "github", "battery", "notification", "push", "alert", "ring"],
      title: "Android APK Download, Install & Alerts",
      reply:
        "<b>Installing AstraTrade Pro on Android:</b><br/>" +
        "1. Download <code>AstraTrade-Pro.apk</code> directly from the Download button (no GitHub login needed).<br/>" +
        "2. If Android warns 'Blocked / Unknown App', tap <b>Settings → Allow from this source</b> and install.<br/>" +
        "3. On first launch, allow <b>Notifications</b> and <b>Unrestricted Battery</b> so the background scanner and spike alerts stay active.<br/>" +
        "<i>Note: Currently Android-native only (Android 8.0+ / arm64).</i>",
      link: { text: "APK Installation & Permissions Guide", href: "/guide.html#getting-started" }
    },
    {
      id: "pricing_billing",
      tags: ["price", "pricing", "plan", "cost", "pro", "enterprise", "starter", "free", "monthly", "lifetime", "sale", "offer", "discount", "coupon", "razorpay", "payment", "refund", "invoice", "upgrade", "charged twice", "duplicate"],
      title: "Live Plans, Offers & Razorpay Billing",
      reply: function() {
        const cfg = window.__ASTRA_LIVE_CONFIG__;
        const plans = (cfg && Array.isArray(cfg.plans)) ? cfg.plans : [];
        const fmt = (tier, fallbackName) => {
          const p = plans.find(x => String(x.tier || "").toUpperCase() === tier);
          if (!p || p.price_inr === undefined || p.price_inr === null) return `<b>${fallbackName}</b> (see live Plans section)`;
          const cyc = String(p.billing_cycle || "").toLowerCase();
          const unit = cyc === "monthly" ? "/month" : (cyc === "quarterly" ? "/quarter" : (cyc === "yearly" ? "/year" : (cyc === "free" ? " forever" : " one-time")));
          const saleTxt = (p.sale_active && p.original_price_inr > p.price_inr)
            ? ` <span style="text-decoration:line-through;opacity:0.65;">₹${Number(p.original_price_inr).toLocaleString("en-IN")}</span> <b>${p.sale_badge || "SALE"}</b>`
            : "";
          return `<b>${p.name || fallbackName} (₹${Number(p.price_inr).toLocaleString("en-IN")}${unit}${saleTxt})</b>`;
        };
        return (
          `• ${fmt("STARTER", "Starter")}: Paper Mode across 4 core indices.<br/>` +
          `• ${fmt("PRO", "Pro Trader")}: 1 live broker + Core Index F&O single-leg + Auto Broker SL.<br/>` +
          `• ${fmt("ENTERPRISE", "Enterprise Desk")}: Up to 5 brokers, All Indian Markets, Screener, Strategy Lab, Time Machine, Hedged Spreads & GTT OCO.<br/><br/>` +
          `For receipts, upgrades, or duplicate-charge refunds (within 48 hrs), raise a <b>Billing Ticket</b> or email <code>billing@astratradepro.in</code> with your Razorpay Payment ID.`
        );
      },
      link: { text: "View Live Plans & Offers", href: "/#pricing" }
    },
    {
      id: "sebi_rules",
      tags: ["sebi", "legal", "static ip", "algo", "compliance", "advisory", "tips", "auto execute", "auto-execute", "nse", "77559"],
      title: "SEBI 2026 Rules, Static IP & White-Box Policy",
      reply:
        "AstraTrade Pro is a <b>transparent, self-directed white-box analytics & risk-management tool</b> — NOT a SEBI-registered Investment Adviser (RIA), Research Analyst (RA), or Stock Broker.<br/><br/>" +
        "• Under SEBI's April 1, 2026 Retail Algo framework & NSE Circular <code>NSE/INSP/77559</code>, client-side Static IP API trading is strictly for eligible self-directed tech-savvy investors operating via their broker's compliant API and undertaking.<br/>" +
        "• Standard users always manually review & approve orders; unattended Auto-Execute is locked off for customer accounts.",
      link: { text: "SEBI 2026 Compliance Details", href: "/guide.html#troubleshooting" }
    },
    {
      id: "how_to_use",
      tags: ["how to use", "guide", "tutorial", "radar", "chart", "option chain", "screener", "time machine", "backtest", "copilot", "paper mode", "live mode", "spread", "gtt"],
      title: "How to Use AstraTrade Pro Modules",
      reply:
        "Every workspace in AstraTrade Pro is built for fast, disciplined decisions:<br/>" +
        "• <b>Command Desk:</b> 6-Timeframe Radar (1m–30m), 8-factor confluence score & Astra Co-Pilot Discipline Card.<br/>" +
        "• <b>Charts:</b> Interactive candlesticks with Supertrend, VWAP, EMA, Bollinger, RSI/MACD & Pattern Reader.<br/>" +
        "• <b>Intel:</b> Live NSE v3 Option Chain OI Mirror, PCR, Max Pain, Bulk/Block Deals & US/India Macro News.<br/>" +
        "• <b>Strategy Lab & Screener:</b> 5-Day Walk-Forward Backtest & Custom Technical/Delivery% Stock Screener.",
      link: { text: "Read Complete App Walkthrough", href: "/guide.html#app-walkthrough" }
    },
    {
      id: "emails_contact",
      tags: ["email", "contact", "support", "phone", "whatsapp", "human", "agent", "talk", "help", "department"],
      title: "Official AstraTrade Pro Email Directory",
      reply:
        "Reach the exact desk directly (or create a tracked ticket right here):<br/>" +
        "• <b>Technical & Broker Help:</b> <code>support@astratradepro.in</code><br/>" +
        "• <b>Automated License Keys:</b> <code>activation@astratradepro.in</code><br/>" +
        "• <b>Billing, Invoices & Refunds:</b> <code>billing@astratradepro.in</code><br/>" +
        "• <b>General & Partnerships:</b> <code>contact@astratradepro.in</code><br/>" +
        "• <b>Compliance & Escalations:</b> <code>admin@astratradepro.in</code>",
      link: { text: "Go to Contact Desk", href: "/#contact" }
    }
  ];

  // Inject styles
  const style = document.createElement("style");
  style.textContent = `
    #astraBotFab {
      position: fixed; right: 20px; bottom: 20px; z-index: 9500;
      display: flex; align-items: center; gap: 8px;
      padding: 12px 16px; border-radius: 999px; border: 1.5px solid #38bdf8;
      background: linear-gradient(135deg, #0284c7, #4f46e5); color: #fff;
      font-weight: 800; font-size: 13px; cursor: pointer;
      box-shadow: 0 12px 32px rgba(2,132,199,0.45); transition: transform .18s, box-shadow .18s;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Inter, sans-serif;
    }
    #astraBotFab:hover { transform: translateY(-2px); box-shadow: 0 16px 38px rgba(56,189,248,0.5); }
    #astraBotPanel {
      position: fixed; right: 20px; bottom: 78px; z-index: 9501;
      width: 375px; max-width: calc(100vw - 24px); height: 540px; max-height: calc(100vh - 104px);
      background: #0b1222; border: 1.5px solid #2f4673; border-radius: 18px;
      box-shadow: 0 24px 70px rgba(0,0,0,0.85); display: none; flex-direction: column; overflow: hidden;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Inter, sans-serif; color: #f8fafc;
    }
    #astraBotPanel.open { display: flex; }
    .ab-head {
      padding: 13px 15px; background: linear-gradient(135deg, rgba(14,165,233,0.18), rgba(99,102,241,0.18));
      border-bottom: 1px solid #1d2c4a; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .ab-title { font-size: 14px; font-weight: 800; color: #fff; display: flex; align-items: center; gap: 7px; }
    .ab-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; }
    .ab-sub { font-size: 11px; color: #94a3b8; }
    .ab-close { background: #141f38; border: 1px solid #2f4673; color: #cbd5e1; border-radius: 8px; padding: 4px 9px; cursor: pointer; font-weight: 700; }
    .ab-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 8px 12px; background: #070c18; border-bottom: 1px solid #1d2c4a; }
    .ab-tab {
      padding: 7px; border-radius: 8px; border: 1px solid #1d2c4a; background: #0e1629; color: #94a3b8;
      font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .ab-tab.active { background: #0284c7; border-color: #38bdf8; color: #fff; }
    .ab-body { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
    .ab-msg { max-width: 90%; padding: 10px 12px; border-radius: 12px; font-size: 12.5px; line-height: 1.5; word-break: break-word; }
    .ab-msg.bot { align-self: flex-start; background: #131e36; border: 1px solid #1d2c4a; color: #e2e8f0; border-bottom-left-radius: 4px; }
    .ab-msg.user { align-self: flex-end; background: linear-gradient(135deg, #0284c7, #2563eb); color: #fff; border-bottom-right-radius: 4px; }
    .ab-msg code { background: #050912; color: #38bdf8; padding: 1px 5px; border-radius: 4px; font-size: 11.5px; }
    .ab-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
    .ab-chip {
      padding: 5px 9px; border-radius: 999px; border: 1px solid rgba(56,189,248,0.4);
      background: rgba(56,189,248,0.1); color: #7dd3fc; font-size: 11px; font-weight: 700; cursor: pointer;
    }
    .ab-chip:hover { background: rgba(56,189,248,0.22); color: #fff; }
    .ab-link {
      display: inline-block; margin-top: 8px; padding: 5px 10px; border-radius: 7px;
      background: rgba(16,185,129,0.14); border: 1px solid rgba(16,185,129,0.45);
      color: #6ee7b7; font-size: 11.5px; font-weight: 700; text-decoration: none;
    }
    .ab-foot { padding: 10px; border-top: 1px solid #1d2c4a; background: #070c18; display: flex; gap: 7px; }
    .ab-foot input {
      flex: 1; background: #141f38; border: 1px solid #2f4673; border-radius: 9px;
      padding: 8px 10px; color: #fff; font-size: 12.5px; outline: none; margin: 0;
    }
    .ab-foot button {
      background: #0284c7; border: 1px solid #38bdf8; color: #fff; border-radius: 9px;
      padding: 0 13px; font-weight: 800; font-size: 12.5px; cursor: pointer;
    }
    .ab-form label { display: block; font-size: 11px; font-weight: 700; color: #94a3b8; margin: 6px 0 3px; }
    .ab-form input, .ab-form select, .ab-form textarea {
      width: 100%; background: #141f38; border: 1px solid #2f4673; border-radius: 8px;
      padding: 8px 10px; color: #fff; font-size: 12.5px; outline: none; margin-bottom: 4px;
    }
    .ab-submit {
      width: 100%; margin-top: 8px; padding: 10px; border-radius: 9px; border: 1px solid #10b981;
      background: linear-gradient(135deg, #059669, #10b981); color: #fff; font-weight: 800; font-size: 13px; cursor: pointer;
    }
    .ab-submit:disabled { opacity: 0.6; cursor: not-allowed; }
    .ab-ticket-ok {
      padding: 12px; border-radius: 11px; background: rgba(16,185,129,0.12);
      border: 1px solid rgba(16,185,129,0.5); font-size: 12.5px; line-height: 1.55; color: #d1fae5;
    }
  `;
  document.head.appendChild(style);

  // Build widget DOM
  const fab = document.createElement("button");
  fab.id = "astraBotFab";
  fab.type = "button";
  fab.innerHTML = `<span style="font-size:16px;">💬</span><span>AI Help &amp; Ticket</span>`;

  const panel = document.createElement("div");
  panel.id = "astraBotPanel";
  panel.innerHTML = `
    <div class="ab-head">
      <div>
        <div class="ab-title"><span class="ab-dot"></span> Astra AI Assistant</div>
        <div class="ab-sub">Instant Answers • Free 24/7 Ticket Desk</div>
      </div>
      <button class="ab-close" type="button" id="abCloseBtn">&times;</button>
    </div>
    <div class="ab-tabs">
      <button class="ab-tab active" type="button" id="abTabChat">AI Instant Help</button>
      <button class="ab-tab" type="button" id="abTabTicket">Raise Support Ticket</button>
    </div>
    <div class="ab-body" id="abChatView"></div>
    <div class="ab-body" id="abTicketView" style="display:none;">
      <form class="ab-form" id="abTicketForm">
        <div style="font-size:12px; color:#cbd5e1; margin-bottom:4px;">Stuck or need manual verification? Create a tracked ticket — routed straight to the right <code>@astratradepro.in</code> inbox.</div>
        <label>Department / Issue Type</label>
        <select id="abTkCat">
          <option value="SUPPORT">Technical / Broker Setup (support@)</option>
          <option value="ACTIVATION">Missing License Key / Activation (support@)</option>
          <option value="BILLING">Payment / Invoice / Refund (billing@)</option>
          <option value="GENERAL">General Inquiry / Feedback (contact@)</option>
          <option value="LEGAL">Legal / Compliance / Security (admin@)</option>
        </select>
        <label>Your Name</label>
        <input id="abTkName" type="text" required placeholder="e.g. Rahul Sharma" />
        <label>Account Email Address</label>
        <input id="abTkEmail" type="email" required placeholder="you@example.com" />
        <label>Broker / Razorpay Payment ID (Optional)</label>
        <input id="abTkRef" type="text" placeholder="e.g. Zerodha / pay_XXXXXXXX" />
        <label>Describe Your Issue</label>
        <textarea id="abTkMsg" rows="3" required placeholder="Tell us what happened or paste any error message..."></textarea>
        <button class="ab-submit" type="submit" id="abTkBtn">Create Support Ticket</button>
      </form>
      <div id="abTkResult" style="display:none;"></div>
    </div>
    <form class="ab-foot" id="abChatForm">
      <input id="abChatInput" type="text" autocomplete="off" placeholder="Ask about signup, Zerodha, key, APK..." />
      <button type="submit">Ask</button>
    </form>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  const chatView = document.getElementById("abChatView");
  const ticketView = document.getElementById("abTicketView");
  const chatForm = document.getElementById("abChatForm");
  const chatInput = document.getElementById("abChatInput");
  const tabChat = document.getElementById("abTabChat");
  const tabTicket = document.getElementById("abTabTicket");

  function switchMode(mode) {
    const isChat = mode === "chat";
    tabChat.classList.toggle("active", isChat);
    tabTicket.classList.toggle("active", !isChat);
    chatView.style.display = isChat ? "flex" : "none";
    chatForm.style.display = isChat ? "flex" : "none";
    ticketView.style.display = isChat ? "none" : "flex";
    if (!isChat) {
      try {
        const raw = localStorage.getItem("astratrade_pro_account_store_v3");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.user) {
            if (!document.getElementById("abTkName").value && parsed.user.name) document.getElementById("abTkName").value = parsed.user.name;
            if (!document.getElementById("abTkEmail").value && parsed.user.email) document.getElementById("abTkEmail").value = parsed.user.email;
          }
        }
      } catch {}
    }
  }

  function addMsg(role, html) {
    const d = document.createElement("div");
    d.className = "ab-msg " + role;
    d.innerHTML = html;
    chatView.appendChild(d);
    chatView.scrollTop = chatView.scrollHeight;
  }

  function addQuickChips() {
    const wrap = document.createElement("div");
    wrap.className = "ab-chips";
    const prompts = [
      "How to Sign Up & Activate Key?",
      "Connect Zerodha Kite",
      "Connect Angel One / Dhan / Upstox",
      "Broker logged out after 6 AM",
      "Install Android APK",
      "Raise Support Ticket"
    ];
    prompts.forEach(p => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ab-chip";
      b.textContent = p;
      b.onclick = () => {
        if (p === "Raise Support Ticket") { switchMode("ticket"); return; }
        handleUserQuestion(p);
      };
      wrap.appendChild(b);
    });
    chatView.appendChild(wrap);
    chatView.scrollTop = chatView.scrollHeight;
  }

  function findBestAnswer(query) {
    const q = String(query || "").toLowerCase();
    if (/(ticket|raise|human|create a ticket|talk to support|didn't work|still stuck|not solved)/.test(q)) {
      return { openTicket: true };
    }
    let best = null, bestScore = 0;
    for (const item of KB) {
      let score = 0;
      for (const tag of item.tags) {
        if (q.includes(tag)) score += tag.includes(" ") ? 3 : 2;
      }
      if (score > bestScore) { bestScore = score; best = item; }
    }
    return bestScore > 0 ? best : null;
  }

  function handleUserQuestion(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    addMsg("user", clean.replace(/&/g, "&amp;").replace(/</g, "&lt;"));

    const hit = findBestAnswer(clean);
    if (hit && hit.openTicket) {
      addMsg("bot", "No problem! I'm opening the <b>Support Ticket</b> form so your request gets a Ticket ID and goes straight to our team.");
      setTimeout(() => switchMode("ticket"), 350);
      return;
    }

    if (hit) {
      const linkHtml = hit.link ? `<br/><a class="ab-link" href="${hit.link.href}">${hit.link.text} &rarr;</a>` : "";
      const escalateBtn = `<button type="button" class="ab-chip" style="margin-top:8px;" onclick="window.__astraOpenTicket()">Still stuck? Raise Ticket</button>`;
      addMsg("bot", `<b>${hit.title}</b><br/>${(typeof hit.reply === "function" ? hit.reply() : hit.reply)}${linkHtml}<div style="margin-top:4px;">${escalateBtn}</div>`);
    } else {
      addMsg(
        "bot",
        "I couldn't find an exact match for that question. You can check our complete <a class='ab-link' href='/guide.html'>User &amp; Broker Guide</a> or create a tracked support ticket so our team replies directly to your email:" +
        `<div style="margin-top:8px;"><button type="button" class="ab-chip" onclick="window.__astraOpenTicket()">Create Support Ticket Now</button></div>`
      );
    }
  }

  window.__astraOpenTicket = function (presetCategory) {
    panel.classList.add("open");
    switchMode("ticket");
    if (presetCategory && document.getElementById("abTkCat")) {
      document.getElementById("abTkCat").value = presetCategory;
    }
  };
  window.__astraOpenBot = function () {
    panel.classList.add("open");
    switchMode("chat");
  };

  // Seed welcome message
  addMsg(
    "bot",
    "Hi! I'm <b>Astra AI Assistant</b>. Ask me anything about signing up, activating your license key, connecting any of the 9 Indian brokers, or installing the Android APK — or tap <b>Raise Support Ticket</b> anytime."
  );
  addQuickChips();

  fab.onclick = () => panel.classList.toggle("open");
  document.getElementById("abCloseBtn").onclick = () => panel.classList.remove("open");
  tabChat.onclick = () => switchMode("chat");
  tabTicket.onclick = () => switchMode("ticket");

  chatForm.onsubmit = (e) => {
    e.preventDefault();
    const val = chatInput.value;
    chatInput.value = "";
    handleUserQuestion(val);
  };

  document.getElementById("abTicketForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById("abTkBtn");
    const resBox = document.getElementById("abTkResult");
    const cat = document.getElementById("abTkCat").value;
    const name = document.getElementById("abTkName").value.trim();
    const email = document.getElementById("abTkEmail").value.trim();
    const ref = document.getElementById("abTkRef").value.trim();
    const message = document.getElementById("abTkMsg").value.trim();

    btn.disabled = true;
    btn.textContent = "Creating Ticket...";
    resBox.style.display = "none";

    const isPayRef = /^pay_/i.test(ref);
    const payload = {
      category: cat,
      name,
      email,
      broker: isPayRef ? "" : ref,
      payment_id: isPayRef ? ref : "",
      subject: `[${cat}] Help request from ${name || email}`,
      message,
      source: "AI_CHATBOT"
    };

    try {
      const r = await fetch("/api/support-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        resBox.style.display = "block";
        resBox.className = "ab-ticket-ok";
        resBox.innerHTML =
          `<b>✓ Ticket Created Successfully!</b><br/>` +
          `<b>Ticket ID:</b> <code>${d.ticket_id}</code><br/>` +
          `<b>Routed To:</b> ${d.department_label} (<code>${d.department_email}</code>)<br/>` +
          `<div style="margin-top:6px;font-size:11.5px;opacity:0.9;">A confirmation email has been sent to <b>${email}</b>. You can reply directly to that email to attach screenshots.</div>`;
        document.getElementById("abTkMsg").value = "";
      } else {
        throw new Error(d.error || "Ticket API error");
      }
    } catch (err) {
      const targetEmail = cat === "BILLING" ? EMAILS.billing : (cat === "GENERAL" ? EMAILS.contact : (cat === "LEGAL" ? EMAILS.admin : EMAILS.support));
      resBox.style.display = "block";
      resBox.className = "ab-ticket-ok";
      resBox.style.borderColor = "#f59e0b";
      resBox.innerHTML =
        `<b>Direct Email Fallback:</b> Could not reach server right now. Click below to send directly to <code>${targetEmail}</code>:<br/>` +
        `<a class="ab-link" href="mailto:${targetEmail}?subject=${encodeURIComponent("AstraTrade Support: " + cat)}&body=${encodeURIComponent("Name: " + name + "\nEmail: " + email + "\nRef: " + ref + "\n\n" + message)}">Open Email Client &rarr;</a>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Create Support Ticket";
    }
  };
})();
