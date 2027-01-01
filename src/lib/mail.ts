import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { db } from "./db";
import { hash, token, HttpError } from "./security";
import { BRAND } from "./brand-colors";

export type Message = { to: string; subject: string; text: string; html?: string; tag: string };

const DEFAULT_FROM = "Meet-Date-Party <contact@meet-date-party.com>";
/** Replies go to the one monitored inbox (forwarded to the owner). */
export const replyTo = () => process.env.MAIL_REPLY_TO || "contact@meet-date-party.com";
/** "Name <addr@host>" or "addr@host" -> parts (Brevo wants them separately). */
export function parseFrom(from = process.env.MAIL_FROM || DEFAULT_FROM) {
  const m = from.match(/^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, "") || undefined, email: m[2] } : { name: undefined, email: from.trim() };
}

/** Brevo transactional email (HTTPS API, https://api.brevo.com/v3/smtp/email). */
export async function sendViaBrevo({ to, subject, text, html, tag }: Message, fetcher: typeof fetch = fetch) {
  const key = process.env.BREVO_API_KEY;
  if (!key) throw new HttpError(503, "Email delivery is not configured.");
  const res = await fetcher("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: parseFrom(),
      replyTo: { email: replyTo() },
      to: [{ email: to }],
      subject,
      textContent: text,
      ...(html ? { htmlContent: html } : {}),
      tags: [tag.replace(/-[a-z0-9]{20,}$/i, "").slice(0, 50)],
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    console.error("mail: brevo api failed", res.status);
    throw new HttpError(502, "Email delivery failed.");
  }
}

/** Resend (HTTPS API). Primary for MAIL_MODE=resend (Brevo is the fallback); fallback for MAIL_MODE=brevo. */
export async function sendViaResend({ to, subject, text, html }: Message, fetcher: typeof fetch = fetch) {
  if (!process.env.RESEND_API_KEY) throw new HttpError(503, "Email delivery is not configured.");
  const res = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || DEFAULT_FROM, reply_to: replyTo(), to, subject, text, ...(html ? { html } : {}) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    console.error("mail: resend api failed", res.status);
    throw new HttpError(502, "Email delivery failed.");
  }
}

/** Brevo first; if Brevo fails (or is not configured) and Resend is configured, Resend sends instead. */
export async function sendBrevoWithFallback(msg: Message, fetcher: typeof fetch = fetch) {
  try {
    await sendViaBrevo(msg, fetcher);
    return "brevo" as const;
  } catch (e) {
    if (!process.env.RESEND_API_KEY) throw e;
    console.error("mail: brevo failed, falling back to resend", e instanceof Error ? e.message : e);
    await sendViaResend(msg, fetcher);
    return "resend" as const;
  }
}

/** Resend first; if Resend fails (or is not configured) and Brevo is configured, Brevo sends instead.
 *  Brevo's free 300/day is shared with another product, so it is only the fallback. */
export async function sendResendWithFallback(msg: Message, fetcher: typeof fetch = fetch) {
  try {
    await sendViaResend(msg, fetcher);
    return "resend" as const;
  } catch (e) {
    if (!process.env.BREVO_API_KEY) throw e;
    console.error("mail: resend failed, falling back to brevo", e instanceof Error ? e.message : e);
    await sendViaBrevo(msg, fetcher);
    return "brevo" as const;
  }
}

/** Delivers through Resend (with Brevo fallback), Brevo (with Resend fallback), SMTP, or, outside production, writes to .local/mail. */
export async function deliver(msg: Message) {
  const { to, subject, text, html, tag } = msg;
  if (process.env.MAIL_MODE === "brevo") {
    await sendBrevoWithFallback(msg);
  } else if (process.env.MAIL_MODE === "resend") {
    await sendResendWithFallback(msg);
  } else if (process.env.MAIL_MODE === "smtp") {
    if (!process.env.SMTP_URL)
      throw new HttpError(503, "Email delivery is not configured.");
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM || DEFAULT_FROM,
      replyTo: replyTo(),
      to,
      subject,
      text,
      html,
    });
  } else {
    if (process.env.NODE_ENV === "production")
      throw new HttpError(503, "Production email delivery is not configured.");
    const dir = path.join(process.cwd(), ".local", "mail");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(
      path.join(dir, `${Date.now()}-${tag}.txt`),
      `To: ${to}\nSubject: ${subject}\n\n${text}`,
      { mode: 0o600 },
    );
  }
}

const appBase = () =>
  (process.env.APP_URL || (process.env.NODE_ENV === "production" ? "https://meet-date-party.com" : "http://localhost:3000")).replace(/\/+$/, "");

/** Email verification link (used for OAuth accounts whose provider did not verify the address). */
export async function sendAccountMail(userId: string, email: string, purpose: "verify") {
  const value = token();
  await db.accountToken.create({
    data: {
      userId,
      tokenHash: hash(value),
      purpose,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });
  const url = `${appBase()}/verify-email?token=${value}`;
  const subject = "Confirm your Meet-Date-Party email";
  const text = [
    "Meet-Date-Party: Confirm your email address",
    "",
    url,
    "",
    "This link expires in 24 hours. If you did not request this, you can ignore this message.",
    "Need help? Email contact@meet-date-party.com.",
  ].join("\n");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#080809">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px;border:1px solid #e4e6eb">
<tr><td style="font-size:20px;font-weight:700;color:${BRAND.text};padding-bottom:16px"><img src="${appBase()}/brand/logo-email-96.png" width="48" height="48" alt="" style="vertical-align:middle;border:0;margin-right:10px">Meet-Date-Party</td></tr>
<tr><td style="font-size:16px;line-height:24px;padding-bottom:20px">Confirm your email address to finish setting up your account:</td></tr>
<tr><td align="center" style="padding-bottom:20px"><a href="${url}" style="display:inline-block;background:${BRAND.fill};color:#ffffff;font-weight:600;text-decoration:none;border-radius:6px;padding:12px 24px">Confirm email</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65686c">This link expires in 24 hours. If you did not request this, you can ignore this message. Need help? Email <a href="mailto:contact@meet-date-party.com" style="color:${BRAND.text}">contact@meet-date-party.com</a>.</td></tr>
</table></td></tr></table></body></html>`;
  await deliver({
    to: email,
    subject,
    text,
    html,
    tag: `${purpose}-${userId}`,
  });
}

export function loginCodeMessage(code: string, minutes: number) {
  const subject = `Your Meet-Date-Party sign-in code: ${code}`;
  const text = [
    "Your Meet-Date-Party sign-in code is:",
    "",
    `    ${code}`,
    "",
    `It expires in ${minutes} minutes and can be used once.`,
    "",
    "If you did not try to sign in, you can ignore this email. Never share this code with anyone.",
    "Need help? Reply or email contact@meet-date-party.com.",
    "",
    appBase(),
  ].join("\n");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#080809">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px;border:1px solid #e4e6eb">
<tr><td style="font-size:20px;font-weight:700;color:${BRAND.text};padding-bottom:20px"><img src="${appBase()}/brand/logo-email-96.png" width="48" height="48" alt="" style="vertical-align:middle;border:0;margin-right:10px">Meet-Date-Party</td></tr>
<tr><td style="font-size:16px;line-height:24px;padding-bottom:16px">Use this code to sign in:</td></tr>
<tr><td align="center" style="padding:8px 0 20px"><div style="display:inline-block;font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;font-family:'SFMono-Regular',Menlo,Consolas,monospace;background:${BRAND.soft};color:#080809;border-radius:12px;padding:12px 20px">${code}</div></td></tr>
<tr><td style="font-size:14px;line-height:22px;color:#65686c">It expires in ${minutes} minutes and can be used once.</td></tr>
<tr><td style="font-size:14px;line-height:22px;color:#65686c;padding-top:12px">If you did not try to sign in, you can ignore this email. Never share this code with anyone.</td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65686c;padding-top:12px">Need help? Email <a href="mailto:contact@meet-date-party.com" style="color:${BRAND.text}">contact@meet-date-party.com</a>.</td></tr>
</table>
<p style="font-size:12px;color:#65686c;margin:16px 0 0"><a href="${appBase()}" style="color:#65686c">meet-date-party.com</a></p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

export async function sendLoginCode(email: string, code: string, minutes: number) {
  await deliver({ to: email, ...loginCodeMessage(code, minutes), tag: "login-code" });
}
