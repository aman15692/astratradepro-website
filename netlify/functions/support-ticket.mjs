import { EMAIL_DIRECTORY, escHtml, jsonResp, sendTransactionalEmail, supaFetch } from "./_shared.mjs";

const DEPT_MAP = {
  SUPPORT:    { email: EMAIL_DIRECTORY.support, label: "Technical & Broker Support" },
  ACTIVATION: { email: EMAIL_DIRECTORY.support, label: "License & Activation Support" },
  BILLING:    { email: EMAIL_DIRECTORY.billing, label: "Billing, Payments & Refunds" },
  GENERAL:    { email: EMAIL_DIRECTORY.contact, label: "General Inquiries & Feedback" },
  LEGAL:      { email: EMAIL_DIRECTORY.admin,   label: "Compliance, Legal & Security Escalation" }
};

function makeTicketId() {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const y = String(ist.getUTCFullYear()).slice(-2);
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ATRD-TKT-${y}${m}${d}-${rand}`;
}

export default async (req) => {
  if (req.method === "OPTIONS") return jsonResp({ ok: true });
  if (req.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  let body;
  try { body = await req.json(); } catch { return jsonResp({ error: "Invalid JSON" }, 400); }

  const name = String(body.name || "").trim().slice(0, 80);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
  const rawCat = String(body.category || "SUPPORT").trim().toUpperCase();
  const catKey = DEPT_MAP[rawCat] ? rawCat : "SUPPORT";
  const dept = DEPT_MAP[catKey];
  const broker = String(body.broker || "").trim().slice(0, 40);
  const paymentId = String(body.payment_id || "").trim().slice(0, 60);
  const subject = String(body.subject || `${dept.label} Request`).trim().slice(0, 140);
  const message = String(body.message || "").trim().slice(0, 2000);
  const source = String(body.source || "AI_CHATBOT").trim().slice(0, 32);

  if (!email || !email.includes("@")) {
    return jsonResp({ ok: false, error: "Please enter a valid email address." }, 400);
  }
  if (!message || message.length < 6) {
    return jsonResp({ ok: false, error: "Please describe your issue in a few words so we can help." }, 400);
  }

  const ticketId = makeTicketId();

  // 1. Save ticket in Supabase support_tickets table (graceful if table not created yet)
  let stored = false;
  const dbRes = await supaFetch("support_tickets", {
    method: "POST",
    headers: { "Prefer": "return=minimal" },
    body: JSON.stringify({
      ticket_id: ticketId,
      name: name || email.split("@")[0],
      email,
      category: catKey,
      department_email: dept.email,
      broker,
      payment_id: paymentId,
      subject,
      message,
      status: "open",
      source
    })
  });
  stored = Boolean(dbRes.ok);

  // 2. Notify the exact Zoho Mail department inbox (support@ / billing@ / contact@ / admin@)
  const deptMail = await sendTransactionalEmail({
    toEmail: dept.email,
    toName: dept.label,
    fromName: "AstraTrade Support Desk",
    replyTo: email,
    subject: `[${ticketId}] [${catKey}] ${subject}`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;padding:22px;background:#0e1629;color:#f8fafc;border-radius:12px;">
        <h2 style="color:#38bdf8;margin-top:0;">New Ticket: ${escHtml(ticketId)}</h2>
        <p style="margin:4px 0;"><b>Department:</b> ${escHtml(dept.label)} (${escHtml(dept.email)})</p>
        <p style="margin:4px 0;"><b>From:</b> ${escHtml(name || "User")} &lt;${escHtml(email)}&gt;</p>
        ${broker ? `<p style="margin:4px 0;"><b>Broker:</b> ${escHtml(broker)}</p>` : ""}
        ${paymentId ? `<p style="margin:4px 0;"><b>Payment ID:</b> ${escHtml(paymentId)}</p>` : ""}
        <p style="margin:4px 0;"><b>Source:</b> ${escHtml(source)}</p>
        <div style="margin-top:14px;padding:14px;background:#050912;border:1px solid #1d2c4a;border-radius:10px;white-space:pre-wrap;color:#e2e8f0;line-height:1.55;">${escHtml(message)}</div>
        <p style="font-size:12px;color:#94a3b8;margin-top:14px;">Reply directly to this email in Zoho Mail — Reply-To is already set to <b>${escHtml(email)}</b>.</p>
      </div>`
  }).catch(() => ({ sent: false }));

  // 3. Send instant auto-confirmation email to the customer
  const userMail = await sendTransactionalEmail({
    toEmail: email,
    toName: name || "Trader",
    fromName: "AstraTrade Pro Support",
    replyTo: dept.email,
    subject: `Ticket Received [${ticketId}] — ${subject}`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:22px;background:#0e1629;color:#f8fafc;border-radius:12px;">
        <h2 style="color:#10b981;margin-top:0;">We Received Your Support Ticket</h2>
        <p>Hi ${escHtml(name || "Trader")},</p>
        <p>Your request has been logged and routed to our <b>${escHtml(dept.label)}</b> team.</p>
        <div style="background:#050912;border:1.5px solid #38bdf8;border-radius:10px;padding:12px 16px;margin:14px 0;font-family:monospace;font-size:16px;color:#38bdf8;font-weight:800;">
          Ticket ID: ${escHtml(ticketId)}
        </div>
        <p style="font-size:13px;color:#cbd5e1;"><b>Assigned Desk:</b> ${escHtml(dept.email)}<br/><b>Subject:</b> ${escHtml(subject)}</p>
        <p style="font-size:12.5px;color:#cbd5e1;">While you wait, check our complete setup &amp; broker connection guide at <a href="https://astratradepro.in/guide.html" style="color:#38bdf8;">astratradepro.in/guide.html</a>.</p>
        <p style="font-size:11.5px;color:#94a3b8;border-top:1px solid #1d2c4a;padding-top:10px;margin-top:14px;">You can reply directly to this email to add screenshots or extra details.</p>
      </div>`
  }).catch(() => ({ sent: false }));

  return jsonResp({
    ok: true,
    ticket_id: ticketId,
    department_email: dept.email,
    department_label: dept.label,
    stored,
    email_sent: Boolean(deptMail.sent),
    confirmation_sent: Boolean(userMail.sent)
  });
};

export const config = { path: "/api/support-ticket" };
