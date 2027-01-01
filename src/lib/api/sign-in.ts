// Signing in and out: email codes, confirmation links, finishing a provider sign-in.
import * as slack from "@/lib/slack";
import * as slackOps from "@/lib/slack-ops";
import { clientLimit } from "@/lib/client-limit";
import { recordReferral } from "@/lib/invites-server";
import { attributionFrom, recordEvent, recordOnce } from "@/lib/analytics/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  assert,
  HttpError,
  pendingViewer,
  requireUser,
  publicUser,
  createSession,
  logout,
  rateLimit,
  hash,
  audit,
} from "@/lib/security";
import { sendAccountMail, sendLoginCode } from "@/lib/mail";
import {
  clientIp,
  loginRateLimits,
  CODE_TTL_MINUTES,
  consumeCode,
  issueCode,
  revokeCode,
  userForVerifiedEmail,
} from "@/lib/login-code";
import {
  isAdminHostRequest,
  magicAuthError,
  sendMagicAuthCode,
  workosActive,
  verifyMagicAuthCode,
  WorkOSError,
} from "@/lib/workos";
import { linkWorkOSUser } from "@/lib/workos-link";
import { appealSuspension, suspendedError } from "@/lib/suspensions";
import { json, username, type ApiCall } from "./shared";

export async function signInRoutes({ req, route }: ApiCall): Promise<Response | undefined> {
  if (route === "auth/code/request") {
    const { email } = z
      .object({
        email: z
          .email("Please enter a valid email address.")
          .max(254, "That email address is too long.")
          .transform((v) => v.trim().toLowerCase()),
      })
      .parse(await json(req));
    for (const [key, max, win] of loginRateLimits("code", email, clientIp(req)))
      await rateLimit(
        key,
        max,
        win,
        "Too many sign-in code requests. Check your inbox and spam folder for a code we already sent, or try again later.",
      );
    if (workosActive()) {
      // WorkOS AuthKit Magic Auth emails the code. Same answer whether or not an account exists.
      // Admin host: existing accounts only (no code is sent for unknown addresses; same answer either way).
      const skip = isAdminHostRequest(req) && !(await db.user.findUnique({ where: { email }, select: { id: true } }));
      try {
        if (!skip) await sendMagicAuthCode(email);
      } catch (e) {
        const status = e instanceof WorkOSError ? e.status : 0;
        console.error("workos magic auth: send failed", status, e instanceof WorkOSError ? e.code : "");
        // A 4xx other than rate limiting (e.g. an address WorkOS rejects) keeps the neutral answer.
        if (status === 0 || status >= 500 || status === 429) {
          const [st, msg] = magicAuthError("send", e);
          throw new HttpError(st, msg);
        }
      }
      return NextResponse.json({
        ok: true,
        message: "We sent a 6-digit code to " + email + ". Check your spam folder if you don't see it.",
        resendIn: 60,
        expiresIn: CODE_TTL_MINUTES * 60,
      });
    }
    if (isAdminHostRequest(req) && !(await db.user.findUnique({ where: { email }, select: { id: true } })))
      return NextResponse.json({
        ok: true,
        message: "We sent a 6-digit code to " + email + ". Check your spam folder if you don't see it.",
        resendIn: 60,
        expiresIn: CODE_TTL_MINUTES * 60,
      });
    const { code, resendIn } = await issueCode(email);
    // Every address gets a code (new addresses sign up), so the answer never reveals whether an account exists.
    if (code) {
      try {
        await sendLoginCode(email, code, CODE_TTL_MINUTES);
      } catch (e) {
        // No cooldown for a code nobody received; report a clear, retryable error.
        await revokeCode(email, code).catch(() => {});
        console.error("login code: delivery failed", e instanceof Error ? e.message : e);
        slackOps.emailFailure(e);
        throw new HttpError(502, "We couldn't send your code right now. Please try again in a moment.");
      }
      return NextResponse.json({
        ok: true,
        alreadySent: false,
        message: "We sent a 6-digit code to " + email + ". Check your spam folder if you don't see it.",
        resendIn,
        expiresIn: CODE_TTL_MINUTES * 60,
      });
    }
    return NextResponse.json({
      ok: true,
      alreadySent: true,
      message: `We already sent a code to ${email}. Check your inbox and spam folder, or wait ${resendIn}s to request another.`,
      resendIn,
      expiresIn: CODE_TTL_MINUTES * 60,
    });
  }
  if (route === "auth/suspension/appeal") {
    // The token comes from a just-verified email code, so a suspended member can appeal without a session.
    await rateLimit("suspension-appeal:" + clientIp(req), 20, 3600);
    const { token, message } = z
      .object({ token: z.string().max(300), message: z.string().trim().min(10, "Tell us in a few words why you disagree.").max(2000) })
      .parse(await json(req));
    await appealSuspension(token, message);
    return NextResponse.json({ ok: true });
  }
  if (route === "auth/code/verify") {
    const data = z
      .object({
        email: z
          .email("Please enter a valid email address.")
          .max(254, "That email address is too long.")
          .transform((v) => v.trim().toLowerCase()),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
      })
      .parse(await json(req));
    for (const [key, max, win] of loginRateLimits("verify", data.email, clientIp(req)))
      await rateLimit(
        key,
        max,
        win,
        "Too many code attempts. Please wait 15 minutes or request a new code.",
      );
    let user, created;
    if (workosActive()) {
      let wu;
      try {
        wu = await verifyMagicAuthCode(data.email, data.code);
      } catch (e) {
        const [st, msg] = magicAuthError("verify", e);
        if (st < 500) void slackOps.authFailure();
        throw new HttpError(st, msg);
      }
      // Same checks as the builtin path before any session: pending deletion, admin-host existing-only.
      const existing = await db.user.findUnique({ where: { email: wu.email } });
      assert(
        !(existing?.deletionRequestedAt && !existing.deletedAt),
        403,
        "This account is scheduled for deletion. To cancel, restore it at /account/restore.",
      );
      assert(existing || !isAdminHostRequest(req), 403, "There is no staff account for this email.");
      // Magic Auth proves the address: link by verified email (roles such as ADMIN are kept).
      ({ user, created } = await linkWorkOSUser(db, { ...wu, emailVerified: true }));
      if (user.suspended) throw await suspendedError(user.id);
      if (!user.emailVerifiedAt)
        user = await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    } else {
      try {
        await consumeCode(data.email, data.code);
      } catch (e) {
        void slackOps.authFailure();
        throw e;
      }
      assert(
        !isAdminHostRequest(req) || (await db.user.findUnique({ where: { email: data.email }, select: { id: true } })),
        403,
        "There is no staff account for this email.",
      );
      ({ user, created } = await userForVerifiedEmail(data.email));
    }
    await createSession(user.id); // rotates any previous session cookie
    if (created) slack.notifySignup();
    if (user.role === "ADMIN") await slackOps.staffDevice(user, req.headers.get("user-agent") ?? "");
    if (user.emailVerifiedAt) await recordOnce("email_verified", user.id, { props: { method: "email_code" }, req });
    await audit(user.id, created ? "account.register.code" : "account.login.code", user.id);
    return NextResponse.json({
      ...publicUser(user),
      next: user.ageConfirmedAt ? null : "/complete-profile",
    });
  }
  if (
    route === "auth/login" ||
    route === "auth/register" ||
    route === "auth/forgot" ||
    route === "auth/reset"
  )
    throw new HttpError(
      410,
      "Passwords are no longer used. Sign in with a one-time email code at /login (POST /api/auth/code/request).",
    );
  if (route === "auth/logout") {
    await logout();
    return NextResponse.json({ ok: true });
  }
  if (route === "auth/resend") {
    const user = await requireUser();
    await rateLimit("verify:" + user.id, 3, 3600);
    if (!user.emailVerifiedAt)
      await sendAccountMail(user.id, user.email, "verify");
    return NextResponse.json({ ok: true });
  }
  if (route === "auth/verify") {
    await clientLimit(req, "account-token", 30, 60);
    const data = z
      .object({ token: z.string().length(64) })
      .parse(await json(req));
    const purpose = "verify";
    const verifiedUserId = await db.$transaction(async (tx) => {
      const t = await tx.accountToken.findUnique({
        where: { tokenHash: hash(data.token) },
      });
      assert(
        t && t.purpose === purpose && !t.usedAt && t.expiresAt > new Date(),
        400,
        "This link is invalid or expired.",
      );
      const used = await tx.accountToken.updateMany({
        where: { id: t.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      assert(used.count === 1, 400, "This link has already been used.");
      await tx.user.update({
        where: { id: t.userId },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: t.userId,
          action: "account." + purpose,
          targetId: t.userId,
        },
      });
      return t.userId;
    });
    await recordOnce("email_verified", verifiedUserId, { req });
    return NextResponse.json({ ok: true });
  }
  if (route === "auth/oauth/complete") {
    // New sign-ups stay unusable until 18+ and the terms are confirmed here (one checkbox).
    const pending = await pendingViewer();
    assert(pending, 401, "Please sign in to continue.");
    await rateLimit("oauth-complete:" + pending.id, 20, 3600);
    const rawBody = await json(req);
    const data = z
      .object({
        name: z
          .string()
          .trim()
          .min(2, "Please enter your name (at least 2 characters).")
          .max(70, "Please use a name under 70 characters.")
          .optional(),
        username: username.optional(),
        ageConfirmed: z.literal(true),
        termsAccepted: z.literal(true),
        // Invite code from the link the visitor came with; anything malformed or unknown is ignored.
        ref: z.string().max(40).optional().catch(undefined),
      })
      .safeParse(rawBody);
    if (!data.success) {
      const consentFailed = data.error.issues.some((i) => i.path[0] === "ageConfirmed" || i.path[0] === "termsAccepted");
      if (consentFailed)
        throw new HttpError(400, "Please confirm you are 18 or older and accept the Terms and Privacy Policy.");
      throw new HttpError(400, data.error.issues[0]?.message || "Please check the details you entered.");
    }
    if (pending.ageConfirmedAt) return NextResponse.json(publicUser(pending));
    const nextUsername = data.data.username ?? pending.username;
    if (nextUsername !== pending.username) {
      const taken = await db.user.findUnique({
        where: { username: nextUsername },
        select: { id: true },
      });
      assert(!taken, 409, "That username is already taken. Try another one.");
    }
    const updated = await db.user.update({
      where: { id: pending.id },
      data: {
        ...(data.data.name ? { name: data.data.name } : {}),
        username: nextUsername,
        ageConfirmedAt: new Date(),
      },
    });
    await audit(updated.id, "account.oauth_complete", updated.id);
    // A failed referral must never block a sign-up.
    const referred = data.data.ref
      ? await recordReferral(updated, data.data.ref).catch((e) => { console.error("referral not recorded", (e as Error).name); return false; })
      : false;
    // Sign-up is complete once 18+ and the terms are confirmed; first-touch campaign labels ride on this request.
    const viaOAuth = await db.oAuthAccount.count({ where: { userId: updated.id } });
    await recordEvent("signup_completed", {
      userId: updated.id, req,
      props: { method: viaOAuth ? "oauth" : "email_code", referred, ...attributionFrom(req) },
    });
    if (referred) await recordEvent("referral_attributed", { userId: updated.id, req });
    let emailDelivery: "sent" | "pending" | "verified" = "verified";
    if (!updated.emailVerifiedAt) {
      try {
        await sendAccountMail(updated.id, updated.email, "verify");
        emailDelivery = "sent";
      } catch {
        emailDelivery = "pending";
      }
    }
    return NextResponse.json({ ...publicUser(updated), emailDelivery });
  }
}
