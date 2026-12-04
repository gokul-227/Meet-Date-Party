import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { db } from "./db";
import { hash, token, HttpError } from "./security";
export async function sendAccountMail(
  userId: string,
  email: string,
  purpose: "verify" | "reset",
) {
  const value = token();
  await db.accountToken.create({
    data: {
      userId,
      tokenHash: hash(value),
      purpose,
      expiresAt: new Date(
        Date.now() + (purpose === "reset" ? 3600000 : 86400000),
      ),
    },
  });
  const base = (process.env.APP_URL || (process.env.NODE_ENV === "production" ? "https://meet-date-party.com" : "http://localhost:3000")).replace(/\/+$/, "");
  const url = `${base}/${purpose === "reset" ? "reset-password" : "verify-email"}?token=${value}`;
  const text = `Meet-Date-Party: ${purpose === "reset" ? "Reset your password" : "Verify your email"}\n\n${url}\n\nIf you did not request this, ignore this message.`;
  const subject = `Meet-Date-Party ${purpose === "reset" ? "password recovery" : "email verification"}`;
  if (process.env.MAIL_MODE === "resend") {
    // HTTPS API: works on hosts that block outbound SMTP ports (e.g. Render free).
    if (!process.env.RESEND_API_KEY)
      throw new HttpError(503, "Email delivery is not configured.");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: email, subject, text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error("mail: resend api failed", res.status);
      throw new HttpError(502, "Email delivery failed.");
    }
  } else if (process.env.MAIL_MODE === "smtp") {
    if (!process.env.SMTP_URL)
      throw new HttpError(503, "Email delivery is not configured.");
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject,
      text,
    });
  } else {
    if (process.env.NODE_ENV === "production")
      throw new HttpError(503, "Production email delivery is not configured.");
    const dir = path.join(process.cwd(), ".local", "mail");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(
      path.join(dir, `${Date.now()}-${purpose}-${userId}.txt`),
      `To: ${email}\n${text}`,
      { mode: 0o600 },
    );
  }
}
