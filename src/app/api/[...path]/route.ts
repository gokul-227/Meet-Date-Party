import { clientLimit } from "@/lib/client-limit";
import { bellItem } from "@/lib/notification-privacy";
import { requireStepUp } from "@/lib/admin/handler";
import { setRole, setSuspended, touchesStaff } from "@/lib/admin/users";
import { directAccess, visiblePeer } from "@/lib/discovery/chat-access";
import { assertAllowedText, limitFor } from "@/lib/discovery/admin-moderation";
import { assertSelfConfirmAllowed, selfConfirmAllowed } from "@/lib/payments";
import { recordReferral } from "@/lib/invites-server";
import { attributionFrom, recordEvent, recordOnce, recordSubscription, withAnalyticsRequest } from "@/lib/analytics/server";
import { notifyOnce } from "@/lib/discovery/social-core";
import { legacyActionPermission, requirePermission } from "@/lib/admin/permissions";
import { launchCatalogue } from "@/lib/plans";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  assert,
  HttpError,
  viewer,
  pendingViewer,
  requireUser,
  requireCreator,
  requireAdmin,
  verifiedUser,
  publicUser,
  createSession,
  logout,
  checkOrigin,
  rateLimit,
  hash,
  audit,
  activeSubscription,
  canRead,
  canViewProfile,
  isBlockedEitherWay,
  requireProductionCreatorApproval,
  manualCreatorApprovalRequired,
} from "@/lib/security";
import {
  creatorCards,
  feed,
  dashboard,
  adminData,
  conversations,
  thread,
  ownData,
} from "@/lib/queries";
import { sendAccountMail, sendLoginCode } from "@/lib/mail";
import { clientIp, loginRateLimits, mutationBuckets, CODE_TTL_MINUTES, consumeCode, issueCode, revokeCode, userForVerifiedEmail } from "@/lib/login-code";
import { isAdminHostRequest, magicAuthError, sendMagicAuthCode, workosActive, workosProviders, verifyMagicAuthCode, WorkOSError } from "@/lib/workos";
import { enabledProviders as builtinProviders } from "@/lib/oauth";
import { linkWorkOSUser } from "@/lib/workos-link";
import { storeMedia } from "@/lib/storage";
import { assertCheckoutOpen, freeSubscriptionAllowed, sandboxEvent } from "@/lib/payments";
import { readBoundedBody } from "@/lib/request";
import * as slack from "@/lib/slack";
import * as slackOps from "@/lib/slack-ops";
import { logServerError } from "@/lib/ops-log";
import { discoveryDispatch } from "@/lib/discovery/dispatch";
import { ANONYMOUS_MUTATIONS } from "@/lib/auth-gate/server";
import {
  adultOptIn,
  assertNotMonetizable,
  explicitVisible,
  isExplicit,
  markPreview,
} from "@/lib/discovery/adult-content";
import { isReservedUsername } from "@/lib/usernames";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const usernameFormat = z
  .string()
  .min(3)
  .max(30)
  .regex(/^[a-z][a-z0-9_]+$/, "Use lowercase letters, digits and underscores.");
const username = usernameFormat.refine((v) => !isReservedUsername(v), "That username is reserved.");
const id = z.string().min(1).max(100);
async function json(req: Request) {
  const body = new TextDecoder().decode(await readBoundedBody(req, 65536));
  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}
async function notification(
  userId: string,
  type: string,
  text: string,
  href: string,
) {
  await db.notification.create({ data: { userId, type, text, href } });
}
/**
 * SEC-001/SEC-011: per-client mutation buckets (session user id when signed in, else client IP) plus a generous
 * overall ceiling, so one noisy client cannot exhaust everyone's budget. The payment webhook has its own bucket
 * in src/app/api/webhooks/payments/route.ts. Rows live in the RateLimit table; expired rows are pruned here
 * occasionally so the table stays bounded.
 */
async function mutationRateLimit(req: Request) {
  const user = await viewer();
  for (const [key, max, win] of mutationBuckets(user?.id ?? null, clientIp(req))) await rateLimit(key, max, win);
  if (Math.random() < 0.01) {
    try {
      await db.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } } });
    } catch {
      // Best-effort housekeeping; never fail the request over it.
    }
  }
}
async function handler(
  req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const route = path.join("/");
    const url = new URL(req.url);
    const mutating = req.method !== "GET";
    if (mutating) {
      checkOrigin(req);
      await mutationRateLimit(req);
    }
    // Sign-up gate, server side: every mutation needs a signed-in user unless it is part of signing in or one of
    // the few deliberately public endpoints. Checked before any lookup, so anonymous callers always get 401
    // (never a 404 that reveals whether an id exists). See tests/auth-gate-server.test.ts.
    if (mutating && !ANONYMOUS_MUTATIONS.has(route) && !(await viewer()))
      throw new HttpError(401, "Please sign up or log in to continue.");
    if (!mutating && route === "plans") return NextResponse.json(launchCatalogue());
    const discovered = await discoveryDispatch(req, path);
    if (discovered) return discovered;
    if (req.method === "GET") {
      if (route === "auth/providers")
        return NextResponse.json({ providers: workosActive() ? workosProviders() : builtinProviders() });
      const user = await viewer();
      if (route === "me")
        return NextResponse.json(user ? await ownData(user) : null);
      if (route === "creators")
        return NextResponse.json(
          await creatorCards(
            user,
            url.searchParams.get("q")?.slice(0, 100),
            url.searchParams.get("category")?.slice(0, 100),
            url.searchParams.get("free") === "true",
          ),
        );
      if (route === "feed") {
        await requireUser();
        return NextResponse.json(
          await feed(user, {
            bookmarks: url.searchParams.get("bookmarks") === "true",
            author: url.searchParams.get("author") ?? undefined,
            mine: url.searchParams.get("mine") === "true",
            media: url.searchParams.get("media") === "true",
            cursor: url.searchParams.get("cursor") ?? undefined,
            adult: adultOptIn(url),
          }),
        );
      }
      if (path.length === 2 && path[0] === "profile" && path[1]) {
        const creators = await creatorCards(user, "", "", false, path[1]);
        const creator = creators[0];
        assert(creator, 404, "Creator not found.");
        return NextResponse.json({
          creator,
          posts: await feed(user, {
            author: creator.username,
            media: url.searchParams.get("media") === "true",
            cursor: url.searchParams.get("cursor") ?? undefined,
            adult: adultOptIn(url),
          }),
        });
      }
      if (route === "dashboard")
        return NextResponse.json(await dashboard(await requireCreator()));
      if (route === "admin") {
        const staff = await requireAdmin();
        requirePermission(staff, "audit.read");
        requirePermission(staff, "billing.read");
        return NextResponse.json(await adminData());
      }
      if (route === "notifications") {
        const u = await requireUser();
        return NextResponse.json(
          (await db.notification.findMany({
            where: { userId: u.id },
            orderBy: { createdAt: "desc" },
            take: 100,
          })).map(bellItem),
        );
      }
      if (route === "subscriptions") {
        const u = await requireUser();
        const rows = await db.subscription.findMany({
          where: { subscriberId: u.id },
          include: {
            creator: {
              select: { id: true, name: true, username: true, avatarId: true, creator: { select: { category: true, coverId: true } } },
            },
            transactions: { orderBy: { createdAt: "desc" } },
          },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json(
          rows.map(({ creator: { creator: page, ...creator }, ...s }) => ({
            ...s,
            creator: { ...creator, category: page?.category ?? null, coverId: page?.coverId ?? null },
            status:
              s.currentPeriodEnd && s.currentPeriodEnd < new Date()
                ? "EXPIRED"
                : s.status,
            entitled: activeSubscription(s),
            sandboxCheckout: selfConfirmAllowed(),
          })),
        );
      }
      if (route === "conversations")
        return NextResponse.json(await conversations(await requireUser()));
      if (path[0] === "conversations" && path[1])
        return NextResponse.json(
          await thread(
            await requireUser(),
            path[1],
            url.searchParams.get("cursor") ?? undefined,
          ),
        );
      if (path[0] === "comments" && path[1]) {
        const p = await db.post.findUnique({
          where: { id: path[1] },
          include: { author: { select: { suspended: true } } },
        });
        assert(
          p && !p.removed && p.published && !p.author.suspended,
          404,
          "Post not found.",
        );
        assert(
          await canRead(p.authorId, p.visibility, user, p.id),
          403,
          "Subscribe to read comments.",
        );
        assert(
          !isExplicit(p) || explicitVisible(p, user, adultOptIn(url)),
          403,
          "Sign in and confirm you are 18+ to view this post.",
        );
        return NextResponse.json(
          await db.comment.findMany({
            where: { postId: p.id, author: visiblePeer(user?.id) },
            include: {
              author: {
                select: {
                  id: true,
                  name: true,
                  username: true,
                  avatarId: true,
                },
              },
            },
            take: 100,
            orderBy: { createdAt: "asc" },
          }),
        );
      }
    }
    if (req.method === "POST") {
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
          assert(!user.suspended, 403, "This account is suspended.");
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
      const user = await requireUser();
      await rateLimit("user:" + user.id, 100);
      if (route === "auth/password")
        throw new HttpError(
          410,
          "Passwords are no longer used. You sign in with a one-time email code.",
        );
      if (route === "settings") {
        const data = z
          .object({
            name: z.string().trim().min(2).max(70),
            username: usernameFormat,
            emailNotifications: z.boolean(),
            allowMessages: z.boolean(),
            measureReturns: z.boolean().optional(),
            privateProfile: z.boolean(),
            avatarId: id.nullable().optional(),
          })
          .parse(await json(req));
        await assertAllowedText(data.name, data.username);
        // Someone who already has a name that was reserved later keeps it and can still save other settings.
        assert(data.username === user.username || !isReservedUsername(data.username), 400, "That username is reserved.");
        if (data.username !== user.username)
          assert(!(await db.user.findUnique({ where: { username: data.username }, select: { id: true } })), 409, "That username is taken. Choose another one.");
        if (data.avatarId)
          assert(
            await db.media.findFirst({
              where: { id: data.avatarId, ownerId: user.id, purpose: "avatar" },
            }),
            400,
            "Invalid avatar.",
          );
        await db.user.update({
          where: { id: user.id },
          data: {
            name: data.name,
            username: data.username,
            ...(data.avatarId !== undefined ? { avatarId: data.avatarId } : {}),
            settings: {
              upsert: {
                create: {
                  emailNotifications: data.emailNotifications,
                  allowMessages: data.allowMessages,
                  privateProfile: data.privateProfile,
                  measureReturns: data.measureReturns,
                  ...(data.measureReturns === false && { firstHomeWeek: null, returnedNextWeek: false }),
                },
                update: {
                  emailNotifications: data.emailNotifications,
                  allowMessages: data.allowMessages,
                  privateProfile: data.privateProfile,
                  measureReturns: data.measureReturns,
                  ...(data.measureReturns === false && { firstHomeWeek: null, returnedNextWeek: false }),
                },
              },
            },
          },
        });
        await audit(user.id, "account.settings", user.id);
        return NextResponse.json({ ok: true });
      }
      if (route === "creator/profile") {
        await verifiedUser();
        const data = z
          .object({
            bio: z.string().max(1500),
            category: z.enum([
              "Art & design",
              "Photography",
              "Music",
              "Wellness",
              "Food",
              "Lifestyle",
            ]),
            location: z.string().max(100),
            website: z.union([
              z.literal(""),
              z
                .url()
                .refine(
                  (v) => /^https?:\/\//.test(v),
                  "Use an HTTP or HTTPS URL.",
                ),
            ]),
            monthlyPriceCents: z.number().int().min(0).max(100000),
            consent: z.literal(true),
            coverId: id.nullable().optional(),
          })
          .parse(await json(req));
        if (data.coverId)
          assert(
            await db.media.findFirst({
              where: { id: data.coverId, ownerId: user.id, purpose: "cover" },
            }),
            400,
            "Invalid cover.",
          );
        const fields = {
          bio: data.bio,
          category: data.category,
          location: data.location,
          website: data.website,
          monthlyPriceCents: data.monthlyPriceCents,
          ...(data.coverId !== undefined ? { coverId: data.coverId } : {}),
        };
        // Auto-approve (owner decision 2026-12-05): the viewer already passed the 18+ check, so unless the
        // admin toggle "Require manual creator approval" is on, a new creator is approved immediately.
        const autoApprove = !!user.ageConfirmedAt && !(await manualCreatorApprovalRequired());
        await db.$transaction([
          db.creatorProfile.upsert({
            where: { userId: user.id },
            create: {
              userId: user.id,
              ...fields,
              consentAcceptedAt: new Date(),
              ...(autoApprove
                ? { verification: "APPROVED" as const, verificationNote: "Auto-approved after the 18+ check." }
                : {}),
            },
            update: fields,
          }),
          db.user.update({
            where: { id: user.id },
            data: { role: user.role === "ADMIN" ? "ADMIN" : "CREATOR" },
          }),
        ]);
        await audit(user.id, "creator.profile", user.id);
        return NextResponse.json({ ok: true });
      }
      if (route === "creator/verification") {
        await requireCreator();
        const profile = await db.creatorProfile.findUnique({
          where: { userId: user.id },
        });
        assert(profile, 400, "Create your creator profile first.");
        assert(
          profile.verification !== "APPROVED",
          409,
          "Your creator verification is already approved.",
        );
        await db.creatorProfile.update({
          where: { userId: user.id },
          data: {
            verification: "PENDING",
            verificationNote: "Creator requested manual verification.",
          },
        });
        await audit(user.id, "creator.verification.request", user.id);
        slack.notifyCreatorVerification(user.id);
        return NextResponse.json({ ok: true });
      }
      if (route === "uploads") {
        await verifiedUser();
        const bytes = await readBoundedBody(req, 11 * 1024 * 1024);
        const form = await new Response(bytes, {
          headers: { "content-type": req.headers.get("content-type") ?? "" },
        }).formData();
        const file = form.get("file");
        assert(file instanceof File, 400, "Choose a file.");
        const purpose = String(form.get("purpose") ?? "post");
        if (purpose === "post" || purpose === "cover") await requireCreator();
        const media = await storeMedia(user, file, purpose);
        return NextResponse.json(
          { id: media.id, mime: media.mime },
          { status: 201 },
        );
      }
      if (route === "posts") {
        await requireCreator();
        await verifiedUser();
        assert(
          await db.creatorProfile.findUnique({ where: { userId: user.id } }),
          400,
          "Create your creator profile before publishing.",
        );
        const data = z
          .object({
            id: id.optional(),
            body: z.string().min(1).max(10000),
            preview: z.string().min(1).max(280),
            visibility: z.enum(["PUBLIC", "SUBSCRIBERS"]),
            published: z.boolean(),
            mediaIds: z.array(id).max(8),
            consent: z.literal(true),
            explicit: z.boolean().default(false),
            // Accepted only to be refused for 18+ posts; set monetization via tiers/ppv endpoints.
            ppvPriceCents: z.number().int().nullable().optional(),
            tierId: id.nullable().optional(),
          })
          .parse(await json(req));
        await requireProductionCreatorApproval(user.id, { adult: data.explicit });
        await assertAllowedText(data.body, data.preview);
        const existingPost = data.id
          ? await db.post.findFirst({
              where: { id: data.id, authorId: user.id, removed: false, communityId: null },
            })
          : null;
        if (data.id) assert(existingPost, 403, "You cannot edit this post.");
        // Owner rule: 18+ posts are allowed but never monetizable (no PPV price, no tier). Subscribers-only
        // visibility IS allowed (owner decision 2026-12-04). Tips are refused per creator in the tips handler.
        assertNotMonetizable(data.explicit, {
          ppvPriceCents: data.ppvPriceCents ?? existingPost?.ppvPriceCents,
          tierId: data.tierId ?? existingPost?.tierId,
          visibility: data.visibility,
        });
        assert(
          data.ppvPriceCents == null && data.tierId == null,
          400,
          "Set prices and tiers from the creator monetization tools.",
        );
        const media = await db.media.findMany({
          where: {
            id: { in: data.mediaIds },
            ownerId: user.id,
            purpose: "post",
            processingStatus: "READY",
          },
        });
        assert(
          data.mediaIds.length === new Set(data.mediaIds).size &&
            media.length === data.mediaIds.length,
          400,
          "Invalid or duplicate post attachment.",
        );
        for (const m of media) {
          const attached = await db.postMedia.findFirst({
            where: {
              mediaId: m.id,
              ...(data.id ? { postId: { not: data.id } } : {}),
            },
          });
          assert(!attached, 400, "Upload a new attachment for each post.");
        }
        const fields = {
          body: data.body,
          preview: markPreview(data.preview, data.explicit),
          explicit: data.explicit,
          visibility: data.visibility,
          published: data.published,
          consentConfirmed: true,
        };
        const post = await db.$transaction(
          async (tx) => {
            for (const mediaId of data.mediaIds)
              assert(
                !(await tx.postMedia.findFirst({
                  where: {
                    mediaId,
                    ...(data.id ? { postId: { not: data.id } } : {}),
                  },
                })),
                409,
                "Attachment already belongs to another post.",
              );
            if (data.id) {
              await tx.postMedia.deleteMany({ where: { postId: data.id } });
              return tx.post.update({
                where: { id: data.id },
                data: {
                  ...fields,
                  media: {
                    create: data.mediaIds.map((mediaId, position) => ({
                      mediaId,
                      position,
                    })),
                  },
                },
              });
            }
            return tx.post.create({
              data: {
                authorId: user.id,
                ...fields,
                media: {
                  create: data.mediaIds.map((mediaId, position) => ({
                    mediaId,
                    position,
                  })),
                },
              },
            });
          },
          { isolationLevel: "Serializable" },
        );
        await audit(user.id, "post.save", post.id);
        return NextResponse.json({ id: post.id }, { status: 201 });
      }
      if (path[0] === "posts" && path[1]) {
        const post = await db.post.findUnique({
          where: { id: path[1] },
          include: { author: { select: { suspended: true } } },
        });
        assert(
          post && !post.removed && !post.author.suspended,
          404,
          "Post not found.",
        );
        if (path[2] === "delete") {
          assert(
            post.authorId === user.id,
            403,
            "You cannot delete this post.",
          );
          await db.post.update({
            where: { id: post.id },
            data: { removed: true },
          });
          await audit(user.id, "post.delete", post.id);
          return NextResponse.json({ ok: true });
        }
        assert(
          post.published || post.authorId === user.id,
          404,
          "Post not found.",
        );
        assert(
          await canRead(post.authorId, post.visibility, user, post.id),
          403,
          "Subscribe to interact with this content.",
        );
        assert(!isExplicit(post) || explicitVisible(post, user, adultOptIn(url)), 403, "Confirm you are 18+ to interact with this post.");
        if (path[2] === "like" || path[2] === "bookmark") {
          await verifiedUser();
          const where = { postId_userId: { postId: post.id, userId: user.id } };
          const existing =
            path[2] === "like"
              ? await db.like.findUnique({ where })
              : await db.bookmark.findUnique({ where });
          const data = { postId: post.id, userId: user.id };
          if (existing) {
            if (path[2] === "like") await db.like.deleteMany({ where: data });
            else await db.bookmark.deleteMany({ where: data });
          } else {
            const added = path[2] === "like"
              ? await db.like.createMany({ data: [data], skipDuplicates: true })
              : await db.bookmark.createMany({ data: [data], skipDuplicates: true });
            if (added.count && path[2] === "like" && post.authorId !== user.id)
              await notifyOnce(
                post.authorId,
                "like",
                `${user.name} liked your post.`,
                "/home",
              );
          }
          return NextResponse.json({ active: !existing });
        }
        if (path[2] === "comments") {
          await verifiedUser();
          const { body } = z
            .object({ body: z.string().trim().min(1).max(1000) })
            .parse(await json(req));
          await assertAllowedText(body);
          const comment = await db.comment.create({
            data: { postId: post.id, authorId: user.id, body },
          });
          if (post.authorId !== user.id)
            await notification(
              post.authorId,
              "comment",
              `${user.name} commented on your post.`,
              "/creator/posts",
            );
          return NextResponse.json({ id: comment.id }, { status: 201 });
        }
      }
      if (route === "follow") {
        await verifiedUser();
        const { creatorId, following } = z
          .object({ creatorId: id, following: z.boolean().optional() })
          .parse(await json(req));
        assert(
          creatorId !== user.id &&
            (await db.creatorProfile.findFirst({
              where: {
                userId: creatorId,
                user: { suspended: false, role: { in: ["CREATOR", "ADMIN"] } },
              },
            })) &&
            (await canViewProfile(creatorId, user)),
          400,
          "Invalid creator.",
        );
        const where = {
          followerId_followedId: { followerId: user.id, followedId: creatorId },
        };
        const old = await db.follow.findUnique({ where });
        // `following` sets the state instead of toggling (sign-up gate replay after sign-in).
        if (following !== undefined && !!old === following) return NextResponse.json({ following });
        if (old) await db.follow.delete({ where });
        else {
          await db.follow.create({
            data: { followerId: user.id, followedId: creatorId },
          });
          await notifyOnce(
            creatorId,
            "follow",
            `${user.name} followed you.`,
            "/creator/subscribers",
          );
        }
        return NextResponse.json({ following: !old });
      }
      if (route === "subscriptions/checkout") {
        // Paid checkouts are refused below by assertCheckoutOpen (503, "not open yet") before anything is
        // written; free subscriptions need no payment provider and stay open.
        await verifiedUser();
        const data = z
          .object({ creatorId: id, idempotencyKey: z.string().uuid() })
          .parse(await json(req));
        assert(
          data.creatorId !== user.id,
          400,
          "You cannot subscribe to yourself.",
        );
        const creator = await db.creatorProfile.findFirst({
          where: {
            userId: data.creatorId,
            user: { suspended: false, role: { in: ["CREATOR", "ADMIN"] } },
          },
        });
        assert(
          creator && (await canViewProfile(data.creatorId, user)),
          404,
          "Creator not found.",
        );
        await requireProductionCreatorApproval(data.creatorId);
        assertCheckoutOpen(creator.monthlyPriceCents);
        const result = await db.$transaction(
          async (tx) => {
            const old = await tx.paymentTransaction.findUnique({
              where: { idempotencyKey: data.idempotencyKey },
            });
            if (old) {
              assert(
                old.userId === user.id &&
                  old.subscriptionId ===
                    (
                      await tx.subscription.findUnique({
                        where: {
                          subscriberId_creatorId: {
                            subscriberId: user.id,
                            creatorId: data.creatorId,
                          },
                        },
                      })
                    )?.id,
                409,
                "Checkout key already used.",
              );
              return old;
            }
            const s = await tx.subscription.findUnique({
              where: {
                subscriberId_creatorId: {
                  subscriberId: user.id,
                  creatorId: data.creatorId,
                },
              },
            });
            assert(
              !activeSubscription(s ?? null),
              409,
              "This subscription is already active.",
            );
            if (s) {
              const pending = await tx.paymentTransaction.findFirst({
                where: { subscriptionId: s.id, status: "PENDING" },
              });
              if (pending) return pending;
            }
            const sub = await tx.subscription.upsert({
              where: {
                subscriberId_creatorId: {
                  subscriberId: user.id,
                  creatorId: data.creatorId,
                },
              },
              create: {
                subscriberId: user.id,
                creatorId: data.creatorId,
                priceCents: creator.monthlyPriceCents,
                currency: "EUR",
              },
              update: {
                status: "PENDING",
                priceCents: creator.monthlyPriceCents,
                currency: "EUR",
              },
            });
            return tx.paymentTransaction.create({
              data: {
                userId: user.id,
                subscriptionId: sub.id,
                amountCents: creator.monthlyPriceCents,
                currency: "EUR",
                idempotencyKey: data.idempotencyKey,
              },
            });
          },
          { isolationLevel: "Serializable" },
        );
        await recordSubscription("subscription_started", user.id, "creator");
        return NextResponse.json({
          transactionId: result.id,
          amountCents: result.amountCents,
          status: result.status,
          mode: "sandbox",
        });
      }
      if (route === "subscriptions/confirm") {
        await verifiedUser();
        const { transactionId } = z
          .object({ transactionId: id })
          .parse(await json(req));
        const payment = await db.paymentTransaction.findFirst({
          where: { id: transactionId, userId: user.id },
          include: { subscription: { select: { creator: { select: { creator: { select: { monthlyPriceCents: true } } } } } } },
        });
        assert(payment, 404, "Transaction not found.");
        if (payment.status === "SUCCEEDED")
          return NextResponse.json({ ok: true, mode: "sandbox" });
        const price = payment.subscription.creator.creator?.monthlyPriceCents ?? -1;
        await sandboxEvent(payment.id, "payment.succeeded", { free: freeSubscriptionAllowed(payment.amountCents, price) });
        return NextResponse.json({ ok: true, mode: "sandbox" });
      }
      if (route === "subscriptions/cancel" || route === "subscriptions/renew") {
        if (route === "subscriptions/renew") assertSelfConfirmAllowed();
        const { subscriptionId } = z
          .object({ subscriptionId: id })
          .parse(await json(req));
        const s = await db.subscription.findFirst({
          where: { id: subscriptionId, subscriberId: user.id },
        });
        assert(
          s && activeSubscription(s),
          400,
          "Active subscription not found.",
        );
        const renew = route.endsWith("renew");
        await db.subscription.update({
          where: { id: s.id },
          data: { renew, status: renew ? "ACTIVE" : "CANCELED" },
        });
        if (!renew) await recordSubscription("subscription_cancelled", user.id, "creator");
        await notification(
          user.id,
          "subscription",
          renew
            ? "Renewal is on again."
            : "Renewal canceled. Access continues until the period ends.",
          "/subscriptions",
        );
        await audit(
          user.id,
          "subscription." + (renew ? "renew" : "cancel"),
          s.id,
        );
        return NextResponse.json({ ok: true });
      }
      if (route === "subscriptions/refund") {
        await verifiedUser();
        const { transactionId } = z
          .object({ transactionId: id })
          .parse(await json(req));
        const p = await db.paymentTransaction.findFirst({
          where: { id: transactionId, userId: user.id },
        });
        assert(p, 404, "Transaction not found.");
        await sandboxEvent(p.id, "payment.refunded");
        return NextResponse.json({ ok: true, mode: "sandbox" });
      }
      if (route === "conversations") {
        await verifiedUser();
        const { recipientId } = z
          .object({ recipientId: id })
          .parse(await json(req));
        assert(recipientId !== user.id, 400, "Choose another person.");
        const recipient = await db.user.findFirst({
          where: { id: recipientId, suspended: false },
          include: { settings: true },
        });
        assert(
          recipient &&
            recipient.settings?.allowMessages !== false &&
            (await canViewProfile(recipient.id, user)),
          403,
          "This account is not accepting messages.",
        );
        const pairKey = [user.id, recipientId].sort().join(":");
        // First contact with someone new is limited per day, so a fresh account cannot message everyone.
        if (!(await db.conversation.findUnique({ where: { pairKey }, select: { id: true } })))
          for (const [key, max, win] of [["dm-new-hour:" + user.id, 10, 3600], ["dm-new-day:" + user.id, 30, 86400]] as const)
            await rateLimit(key, max, win, "You have started many new conversations recently. Reply to your existing chats or try again later.");
        const c = await db.conversation.upsert({
          where: { pairKey },
          create: {
            pairKey,
            participants: {
              create: [{ userId: user.id }, { userId: recipientId }],
            },
          },
          update: {},
        });
        return NextResponse.json({ id: c.id });
      }
      if (path[0] === "conversations" && path[1]) {
        const c = await db.conversation.findFirst({
          where: { id: path[1], ...directAccess(user.id) },
          include: {
            participants: {
              include: { user: { include: { settings: true } } },
            },
          },
        });
        assert(c, 403, "Conversation access denied.");
        if (path[2] === "read") {
          await db.conversationParticipant.update({
            where: {
              conversationId_userId: { conversationId: c.id, userId: user.id },
            },
            data: { lastReadAt: new Date() },
          });
          return NextResponse.json({ ok: true });
        }
        if (path[2] === "messages") {
          await limitFor("message", user.id);
          await verifiedUser();
          const data = z
            .object({ body: z.string().max(4000), mediaId: id.optional() })
            .parse(await json(req));
          assert(
            data.body.trim() || data.mediaId,
            400,
            "Write a message or attach media.",
          );
          const recipient = c.participants.find((p) => p.userId !== user.id);
          assert(
            recipient &&
              !recipient.user.suspended &&
              recipient.user.settings?.allowMessages !== false &&
              !(await isBlockedEitherWay(user.id, recipient.userId)),
            403,
            "This account is not accepting messages.",
          );
          if (data.mediaId)
            assert(
              await db.media.findFirst({
                where: {
                  id: data.mediaId,
                  ownerId: user.id,
                  purpose: "message",
                  messages: { none: {} },
                },
              }),
              400,
              "Invalid attachment.",
            );
          const m = await db.$transaction(async (tx) => {
            const message = await tx.message.create({
              data: { conversationId: c.id, senderId: user.id, ...data },
            });
            await tx.conversation.update({
              where: { id: c.id },
              data: { updatedAt: new Date() },
            });
            await tx.notification.create({
              data: {
                userId: recipient.userId,
                type: "message",
                text: `New message from ${user.name}.`,
                href: "/messages?conversation=" + c.id,
              },
            });
            return message;
          });
          return NextResponse.json({ id: m.id }, { status: 201 });
        }
      }
      if (route === "notifications/read") {
        const { id: notificationId } = z
          .object({ id: id.optional() })
          .parse(await json(req));
        await db.notification.updateMany({
          where: {
            userId: user.id,
            ...(notificationId ? { id: notificationId } : {}),
          },
          data: { readAt: new Date() },
        });
        return NextResponse.json({ ok: true });
      }
      if (route === "reports") {
        await limitFor("report", user.id);
        const data = z
          .object({
            postId: id.optional(),
            reason: z.string().trim().min(10).max(2000),
          })
          .parse(await json(req));
        if (data.postId)
          assert(
            await db.post.findUnique({ where: { id: data.postId } }),
            404,
            "Post not found.",
          );
        const report = await db.report.create({
          data: { reporterId: user.id, ...data },
        });
        await audit(user.id, "report.create", report.id);
        slack.notifyReport(report.id, data.postId ? "POST" : "GENERAL");
        return NextResponse.json({ id: report.id }, { status: 201 });
      }
      if (route === "admin/action") {
        await requireAdmin();
        const data = z
          .object({
            action: z.enum([
              "suspend",
              "unsuspend",
              "approve",
              "reject",
              "role",
              "remove",
              "restore",
              "resolve",
              "dismiss",
            ]),
            targetId: id,
            role: z.enum(["SUBSCRIBER", "CREATOR", "ADMIN"]).optional(),
            note: z.string().min(5).max(1000),
          })
          .parse(await json(req));
        // SEC-007: same per-action staff permissions as the console (granting ADMIN is OWNER-only).
        requirePermission(user, legacyActionPermission(data.action, data.role));
        if (data.action === "role") {
          assert(data.role, 400, "Choose a role.");
          if (await touchesStaff(data.targetId, data.role)) {
            requirePermission(user, "staff.manage");
            await requireStepUp({ req }, user);
          }
          return NextResponse.json(await setRole(user, data.targetId, data.role, data.note, "legacy"));
        }
        if (data.action === "suspend" || data.action === "unsuspend")
          return NextResponse.json(await setSuspended(user, data.targetId, data.action === "suspend", data.note, "legacy"));
        await db.$transaction(async (tx) => {
          if (["approve", "reject"].includes(data.action))
            await tx.creatorProfile.update({
              where: { userId: data.targetId },
              data: {
                verification:
                  data.action === "approve" ? "APPROVED" : "REJECTED",
                verificationNote: data.note,
              },
            });
          if (["remove", "restore"].includes(data.action))
            await tx.post.update({
              where: { id: data.targetId },
              data: { removed: data.action === "remove" },
            });
          if (["resolve", "dismiss"].includes(data.action))
            await tx.report.update({
              where: { id: data.targetId },
              data: {
                reviewerId: user.id,
                status: data.action === "resolve" ? "RESOLVED" : "DISMISSED",
                resolution: data.note,
              },
            });
          await tx.auditLog.create({
            data: {
              actorId: user.id,
              action: "admin." + data.action,
              targetId: data.targetId,
              detail: data.note,
            },
          });
        });
        return NextResponse.json({ ok: true });
      }
    }
    throw new HttpError(404, "Endpoint not found.");
  } catch (error) {
    if (error instanceof HttpError && error.status === 400 && req.url.includes("/api/auth/verify"))
      slack.notifyVerifyFailed(error.message);
    if (error instanceof HttpError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    if (error instanceof z.ZodError) {
      const isAuth = req.url.includes("/api/auth/");
      return NextResponse.json(
        {
          error: error.issues
            .map((e) => (isAuth || !e.path.length ? e.message : `${e.path.join(".")}: ${e.message}`))
            .join(" "),
        },
        { status: 400 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        return NextResponse.json(
          { error: "Someone already uses that, or you already sent it. Change it and try again." },
          { status: 409 },
        );
      if (error.code === "P2034")
        return NextResponse.json(
          { error: "A concurrent update occurred. Please try again." },
          { status: 409 },
        );
      if (error.code === "P2025")
        return NextResponse.json(
          { error: "Record not found." },
          { status: 404 },
        );
    }
    const requestId = logServerError(req, error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again.", requestId },
      { status: 500, headers: { "x-request-id": requestId } },
    );
  }
}
async function privateHandler(
  req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const response = await withAnalyticsRequest(req, () => handler(req, context));
  response.headers.set("Vary", "Cookie");
  if (response.headers.has("Cache-Control")) return response;
  // Anonymous reads of public discovery listings (no session cookie) may be cached briefly by the browser and any
  // shared cache; everything else, and every signed-in response, stays private.
  const path = (await context.params).path ?? [];
  const anonymous = !/(?:^|;\s*)fo_session=/.test(req.headers.get("cookie") ?? "");
  const cacheable =
    req.method === "GET" &&
    response.status === 200 &&
    anonymous &&
    !new URL(req.url).searchParams.has("invite") &&
    PUBLIC_CACHEABLE.has(path[0] ?? "") &&
    !path.some((s) => PRIVATE_SEGMENTS.has(s));
  response.headers.set(
    "Cache-Control",
    cacheable ? "public, max-age=30, s-maxage=60, stale-while-revalidate=300" : "private, no-store",
  );
  return response;
}
const PUBLIC_CACHEABLE = new Set(["geo", "cities", "events", "organizers", "artists", "venues", "communities", "discover"]);
// "suggest" (cities/suggest) answers from the visitor's location headers, so no shared cache may keep it.
const PRIVATE_SEGMENTS = new Set(["me", "mine", "manage", "attendees", "rsvps", "invites", "check-in", "dashboard", "calendar", "ics", "export", "saved", "suggest"]);
export const GET = privateHandler;
export const POST = privateHandler;
