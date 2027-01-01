import { listedPostAccess } from "./discovery/creator-access";
import { directAccess, unreadByConversation, visiblePeer } from "./discovery/chat-access";
import { Prisma, type User } from "@prisma/client";
import { db } from "./db";
import { selfConfirmAllowed } from "./payments";
import {
  activeSubscription,
  assert,
  publicUser,
} from "./security";
import { displayPreview, explicitVisible, isExplicit } from "./discovery/adult-content";
const authorSelect = {
  id: true,
  name: true,
  username: true,
  avatarId: true,
  creator: { select: { category: true, verification: true } },
} as const;
function visibleAuthorWhere(user: User | null): Prisma.UserWhereInput {
  if (user?.role === "ADMIN") return { suspended: false };
  const entitlement: Prisma.UserWhereInput = user
    ? {
        audience: {
          some: {
            subscriberId: user.id,
            status: { in: ["ACTIVE", "CANCELED"] },
            currentPeriodEnd: { gt: new Date() },
          },
        },
      }
    : { id: "__no_anonymous_entitlement__" };
  return {
    ...visiblePeer(user?.id),
    AND: [
      {
        OR: [
          { settings: { is: null } },
          { settings: { is: { privateProfile: false } } },
          ...(user ? [{ id: user.id }, entitlement] : []),
        ],
      },
    ],
  };
}
export async function creatorCards(
  user: User | null,
  q = "",
  category = "",
  free = false,
  exactUsername?: string,
) {
  const candidates = await db.creatorProfile.findMany({
    where: {
      user: {
        ...visibleAuthorWhere(user),
        // Any member can post; only creators have a page.
        role: { in: ["CREATOR", "ADMIN"] },
        ...(exactUsername
          ? { username: exactUsername }
          : {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { username: { contains: q, mode: "insensitive" } },
              ],
            }),
      },
      ...(category ? { category } : {}),
      ...(free ? { monthlyPriceCents: 0 } : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          username: true,
          avatarId: true,
          _count: {
            select: {
              posts: { where: { published: true, removed: false } },
              followers: true,
            },
          },
        },
      },
    },
    take: exactUsername ? 1 : 48,
    orderBy: { createdAt: "asc" },
  });
  const ids = candidates.map(c => c.userId);
  const [subs, follows] = user ? await Promise.all([
    db.subscription.findMany({ where: { subscriberId: user.id, creatorId: { in: ids } } }),
    db.follow.findMany({ where: { followerId: user.id, followedId: { in: ids } } }),
  ]) : [[], []];
  return candidates
    .map((c) => ({
      id: c.user.id,
      profileId: c.id,
      sandboxCheckout: selfConfirmAllowed(),
      name: c.user.name,
      username: c.user.username,
      avatarId: c.user.avatarId,
      bio: c.bio,
      category: c.category,
      location: c.location,
      website: c.website,
      coverId: c.coverId,
      monthlyPriceCents: c.monthlyPriceCents,
      paymentsOpen: selfConfirmAllowed(),
      verification: c.verification,
      createdAt: c.createdAt,
      postCount: c.user._count.posts,
      followerCount: c.user._count.followers,
      subscribed: activeSubscription(
        subs.find((s) => s.creatorId === c.user.id) ?? null,
      ),
      following: follows.some((f) => f.followedId === c.user.id),
    }));
}
export async function feed(
  user: User | null,
  options: {
    author?: string;
    bookmarks?: boolean;
    mine?: boolean;
    cursor?: string;
    media?: boolean;
    adult?: boolean;
  } = {},
) {
  if (options.mine || options.bookmarks) assert(user, 401, "Please sign in to continue.");
  const authorWhere = visibleAuthorWhere(user);
  const where: Prisma.PostWhereInput = {
    removed: false,
    // Community posts follow community membership rules and are served only by the communities handler.
    communityId: null,
    author: authorWhere,
    ...(options.mine ? { authorId: user?.id } : { published: true }),
    ...(options.author
      ? { author: { ...authorWhere, username: options.author } }
      : {}),
    ...(options.bookmarks
      ? { bookmarks: { some: { userId: user?.id ?? "none" } } }
      : {}),
    ...(options.media ? { media: { some: {} } } : {}),
  };
  if (options.cursor) {
    const cursorPost = await db.post.findUnique({
      where: { id: options.cursor },
    });
    assert(cursorPost, 400, "Invalid page cursor.");
    where.OR = [
      { createdAt: { lt: cursorPost.createdAt } },
      { createdAt: cursorPost.createdAt, id: { lt: cursorPost.id } },
    ];
  }
  const posts = await db.post.findMany({
    where,
    include: {
      author: { select: { ...authorSelect, role: true, audience: {
        where: { subscriberId: user?.id ?? "" }, select: { status: true, currentPeriodEnd: true, priceCents: true },
      } } },
      purchases: { where: { userId: user?.id ?? "" }, select: { status: true } },
      media: {
        include: {
          media: { select: { id: true, mime: true, processingStatus: true } },
        },
        orderBy: { position: "asc" },
      },
      tier: { select: { id: true, name: true, priceCents: true } },
      _count: { select: { likes: true, comments: true } },
      likes: { where: { userId: user?.id ?? "none" }, select: { id: true } },
      bookmarks: {
        where: { userId: user?.id ?? "none" },
        select: { id: true },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 11,
  });
  const more = posts.length > 10;
  const shown = posts.slice(0, 10);
  const items = shown.map((p) => {
      const { audience, role, ...rest } = p.author;
      const author = { ...rest, hasPage: !!rest.creator && role !== "SUBSCRIBER" };
      const canAccess = listedPostAccess(p, user, audience[0] ?? null, p.purchases[0]?.status ?? null);
      const explicit = isExplicit(p);
      const ageGated = explicit && !explicitVisible(p, user, !!options.adult);
      const unlocked = canAccess && !ageGated;
      return {
        id: p.id,
        author,
        body: unlocked ? p.body : null,
        preview: displayPreview(p.preview),
        visibility: p.visibility,
        published: p.published,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        locked: !unlocked,
        explicit,
        ageGated,
        // Unlock options for PPV/tier posts (never set on explicit posts, which cannot be monetized).
        ppvPriceCents: !canAccess ? p.ppvPriceCents : null,
        tier: !canAccess && p.tier ? p.tier : null,
        media: unlocked ? p.media.map((m) => m.media) : [],
        likeCount: p._count.likes,
        commentCount: p._count.comments,
        liked: p.likes.length > 0,
        bookmarked: p.bookmarks.length > 0,
      };
    });
  return { items, nextCursor: more ? shown.at(-1)?.id : null };
}
export async function dashboard(user: User) {
  const own = { authorId: user.id, removed: false, communityId: null };
  const [profile, posts, subscriptions, payments, payouts, followerCount, likeCount, commentCount, topPosts] = await Promise.all([
    db.creatorProfile.findUnique({ where: { userId: user.id } }),
    db.post.count({ where: own }),
    db.subscription.findMany({
      where: { creatorId: user.id },
      include: { subscriber: { select: authorSelect } },
      orderBy: { createdAt: "desc" },
    }),
    db.paymentTransaction.findMany({
      where: { subscription: { creatorId: user.id } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.payout.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    db.follow.count({ where: { followedId: user.id } }),
    db.like.count({ where: { post: own } }),
    db.comment.count({ where: { post: own } }),
    db.post.findMany({
      where: { ...own, published: true },
      select: { id: true, body: true, createdAt: true, _count: { select: { likes: true, comments: true, bookmarks: true } } },
      orderBy: [{ likes: { _count: "desc" } }, { createdAt: "desc" }],
      take: 10,
    }),
  ]);
  const aggregate = await db.paymentTransaction.aggregate({
    where: { subscription: { creatorId: user.id }, status: "SUCCEEDED" },
    _sum: { amountCents: true },
  });
  const revenue = aggregate._sum.amountCents ?? 0;
  return {
    profile,
    postCount: posts,
    followerCount,
    likeCount,
    commentCount,
    topPosts: topPosts.map((p) => ({ id: p.id, text: p.body.slice(0, 120), createdAt: p.createdAt, likes: p._count.likes, comments: p._count.comments, saves: p._count.bookmarks })),
    subscriberCount: subscriptions.filter(activeSubscription).length,
    subscriptions: subscriptions.map((s) => ({
      ...s,
      subscriber: { ...s.subscriber, creator: undefined },
    })),
    payments,
    payouts,
    revenueCents: revenue,
    monthly: subscriptions
      .filter(activeSubscription)
      .reduce((sum, s) => sum + s.priceCents, 0),
    mode: "sandbox",
  };
}
export async function adminData() {
  const [users, reports, content, transactions, audits] = await Promise.all([
    db.user.findMany({
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        suspended: true,
        createdAt: true,
        creator: true,
      },
      take: 100,
      orderBy: { createdAt: "desc" },
    }),
    db.report.findMany({
      include: {
        reporter: { select: { username: true } },
        post: { select: { id: true, preview: true } },
      },
      take: 100,
      orderBy: { createdAt: "desc" },
    }),
    db.post.findMany({
      select: {
        id: true,
        body: true,
        preview: true,
        visibility: true,
        published: true,
        removed: true,
        media: { select: { media: { select: { id: true, mime: true } } } },
        author: { select: { username: true } },
        createdAt: true,
      },
      take: 100,
      orderBy: { createdAt: "desc" },
    }),
    db.paymentTransaction.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
    }),
    db.auditLog.findMany({ take: 50, orderBy: { createdAt: "desc" } }),
  ]);
  return { users, reports, content, transactions, audits };
}
export async function conversations(user: User) {
  const rows = await db.conversation.findMany({
    // Outing, event and community chats live at /chats. Listed here they looked like a private chat with one member.
    where: directAccess(user.id),
    include: {
      participants: { include: { user: { select: authorSelect } } },
      messages: { take: 1, orderBy: { createdAt: "desc" } },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  const counts = await unreadByConversation(user.id, rows.map(c => ({
    conversationId: c.id, lastReadAt: c.participants.find(p => p.userId === user.id)!.lastReadAt,
  })));
  return rows.map(c => {
        return {
          id: c.id,
          other: c.participants.find((p) => p.userId !== user.id)?.user,
          lastMessage: c.messages[0]?.deletedAt
            ? "Message deleted"
            : (c.messages[0]?.body ?? ""),
          updatedAt: c.updatedAt,
          unread: counts.get(c.id) ?? 0,
        };
  });
}
export async function thread(user: User, id: string, cursor?: string) {
  assert(
    await db.conversationParticipant.findFirst({
      where: { conversationId: id, userId: user.id, conversation: directAccess(user.id) },
    }),
    403,
    "Conversation access denied.",
  );
  if (cursor)
    assert(
      await db.message.findFirst({ where: { id: cursor, conversationId: id } }),
      400,
      "Invalid conversation cursor.",
    );
  const items = await db.message.findMany({
    where: { conversationId: id },
    include: {
      sender: { select: authorSelect },
      media: { select: { id: true, mime: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  return {
    items: items.slice(0, 50).reverse().map(m => m.deletedAt ? { ...m, body: "", media: null, mediaId: null } : m),
    nextCursor: items.length > 50 ? items[49].id : null,
  };
}
export async function ownData(user: User) {
  const full = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    include: { creator: true, settings: true },
  });
  return {
    ...publicUser(full),
    email: full.email,
    creator: full.creator,
    settings: full.settings,
  };
}
