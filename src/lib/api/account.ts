// A member's own settings, creator page, verification and uploads.
import * as slack from "@/lib/slack";
import { assertAllowedText } from "@/lib/discovery/admin-moderation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit,
  assert,
  HttpError,
  requireUser,
  requireCreator,
  verifiedUser,
  audit,
  manualCreatorApprovalRequired,
} from "@/lib/security";
import { storeMedia } from "@/lib/storage";
import { readBoundedBody } from "@/lib/request";
import { isReservedUsername } from "@/lib/usernames";
import { json, id, usernameFormat, type ApiCall } from "./shared";

export async function accountRoutes({ req, route }: ApiCall, user: Awaited<ReturnType<typeof requireUser>>): Promise<Response | undefined> {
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
    // A cover may be uploaded while a member sets up their creator page; it stays private to them until the page uses it.
    await rateLimit("upload:" + user.id, 100, 3600, "You have uploaded a lot of files. Try again in an hour.");
    const media = await storeMedia(user, file, purpose);
    return NextResponse.json(
      { id: media.id, mime: media.mime },
      { status: 201 },
    );
  }
}
