// GET answers of the member API: who am I, creators, feed, notifications, subscriptions, conversations.
import { bellItem } from "@/lib/notification-privacy";
import { withPictures } from "@/lib/notification-pictures";
import { visiblePeer } from "@/lib/discovery/chat-access";
import { selfConfirmAllowed } from "@/lib/payments";
import { requirePermission } from "@/lib/admin/permissions";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  assert,
  viewer,
  requireUser,
  requireCreator,
  requireAdmin,
  activeSubscription,
  canRead,
} from "@/lib/security";
import { creatorCards, feed, dashboard, adminData, conversations, thread, ownData } from "@/lib/queries";
import { workosActive, workosProviders } from "@/lib/workos";
import { enabledProviders as builtinProviders } from "@/lib/oauth";
import { adultOptIn, explicitVisible, isExplicit } from "@/lib/discovery/adult-content";
import { type ApiCall } from "./shared";

export async function getRoutes({ path, route, url }: ApiCall): Promise<Response | undefined> {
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
      await withPictures(
        (await db.notification.findMany({
          where: { userId: u.id },
          orderBy: { createdAt: "desc" },
          take: 100,
        })).map(bellItem),
      ),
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
    const rows = await db.comment.findMany({
        where: { postId: p.id, author: visiblePeer(user?.id) },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              username: true,
              avatarId: true,
              role: true,
              creator: { select: { id: true } },
            },
          },
        },
        take: 100,
        orderBy: { createdAt: "asc" },
      });
    return NextResponse.json(
      rows.map(({ author: { role, creator, ...author }, ...c }) => ({
        ...c,
        author: { ...author, hasPage: !!creator && role !== "SUBSCRIBER" },
      })),
    );
  }
}
