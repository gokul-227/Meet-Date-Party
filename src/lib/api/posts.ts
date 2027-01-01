// Posts, reactions, comments and following.
import { assertAllowedText } from "@/lib/discovery/admin-moderation";
import { notifyOnce } from "@/lib/discovery/social-core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit,
  assert,
  requireUser,
  verifiedUser,
  audit,
  canRead,
  canViewProfile,
  requireAdultContentOpen,
  requireProductionCreatorApproval,
} from "@/lib/security";
import {
  adultOptIn,
  assertNotMonetizable,
  explicitVisible,
  isExplicit,
  markPreview,
} from "@/lib/discovery/adult-content";
import { json, notification, id, type ApiCall } from "./shared";

export async function postRoutes({ req, path, route, url }: ApiCall, user: Awaited<ReturnType<typeof requireUser>>): Promise<Response | undefined> {
  if (route === "posts") {
    await verifiedUser();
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
    if (data.explicit) requireAdultContentOpen();
    // Any member can post publicly. Posts for subscribers need a creator page (and its approval).
    if (data.visibility === "SUBSCRIBERS") {
      assert(
        user.role !== "SUBSCRIBER" && (await db.creatorProfile.findUnique({ where: { userId: user.id } })),
        403,
        "Set up your creator page to post for subscribers only.",
      );
      await requireProductionCreatorApproval(user.id, { adult: data.explicit });
    }
    if (!data.id) {
      const tooMany = "You have posted a lot. Take a break and try again later.";
      await rateLimit("post:hour:" + user.id, 20, 3600, tooMany);
      await rateLimit("post:day:" + user.id, 60, 86400, tooMany);
    }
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
      if (path[3] && path[4] === "delete") {
        const result = await db.comment.deleteMany({
          where: { id: path[3], postId: post.id, authorId: user.id },
        });
        return NextResponse.json({ removed: result.count > 0 });
      }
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
}
