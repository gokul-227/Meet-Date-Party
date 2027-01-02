"use client";

import { routeHeading } from "@/lib/route-heading";
import { FooterUpdates } from "@/components/footer-updates";
import { BrandLogo } from "@/components/ui/brand-logo";
import { HomeForYou } from "@/components/onboarding/home-for-you";
import { HomeHero } from "@/components/onboarding/home-hero";
import { FirstSteps } from "@/components/everything/first-steps";
import "@/components/everything/everything.css";
import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { LEGAL_LINKS } from "@/lib/legal";
import { SocialShell } from "./social-shell";
import { MediaAttachment } from "./media-attachment";
import { api as request } from "@/lib/client";
import { oauthErrorMessage } from "@/lib/auth-messages";
import { PostComposer } from "./posting/post-composer";
import { YourPosts } from "./posting/your-posts";
import { useRouter } from "next/navigation";
import { CreatorsPage } from "./pages/creators-page";
import { NotificationsPage } from "./pages/notifications-page";
import { MessagesPage } from "./pages/messages-page";
import { ProfilePage } from "./pages/profile-page";
import { SuggestedCreators } from "./suggestions";
import { SavedHeader } from "./pages/bookmarks-page";
import { ReportPostDialog } from "./pages/report-post-dialog";
import { timeAgo } from "./pages/time";
import { AuthPanel, AUTH_ROUTES } from "./account/auth";
import {
  AccountSkeleton,
  SettingsPage,
  StudioDashboard,
  StudioHead,
  StudioSettings,
  SubscriptionsPage,
} from "./account/pages";
import { HomeExtras, HomeStories } from "./discovery/home-extras";
import { WebPostsBlock } from "./web-posts/web-posts";
import {
  Avatar as UIAvatar,
  Badge,
  Button,
  Card,
  Composer as PostPrompt,
  EmptyState,
  ErrorState,
  FeedPost,
  Modal,
  useConfirm,
  useToast,
  PostSkeleton,
  shareLink,
  type MenuItem,
} from "./ui";
import {
  Lock,
  Flag,
  Pencil,
  Trash2,
  Globe,
  SendHorizontal,
  Image as ImageIcon,
  CalendarDays,
  Handshake,
} from "lucide-react";
import type {
  Account,
  Creator,
  Post,
  Comment,
  Page,
  DashboardDTO,
  NotificationDTO,
  SubscriptionDTO,
  Conversation,
  ActResult,
} from "@/lib/types";
/** The quick starters under "What's on your mind", the same on Home, Feed and Your posts. */
const POST_STARTERS = [
  { label: "Photo/video", icon: <ImageIcon size={24} />, color: "var(--success)", href: "/creator/posts/new" },
  { label: "Event", icon: <CalendarDays size={24} />, color: "var(--warning)", href: "/events/new" },
  { label: "Go together", icon: <Handshake size={24} />, color: "var(--brand-text)", href: "/go-together/new" },
];
export type ProfileData = { creator: Creator; posts: Page<Post> };
type RouteData = {
  feed?: Page<Post>;
  profile?: ProfileData;
  dashboard?: DashboardDTO;
  notifications?: NotificationDTO[];
  subscriptions?: SubscriptionDTO[];
  conversations?: Conversation[];
};
const api = <T = ActResult,>(path: string, data?: unknown) =>
  request<T>(path, data);
// 18+ age gate: the opt-in lasts for this browser tab only and is sent as ?adult=1 on feed requests.
const ADULT_KEY = "mdp_adult_optin";
const adultOn = () =>
  typeof window !== "undefined" && sessionStorage.getItem(ADULT_KEY) === "1";
const withAdult = (path: string) =>
  adultOn() ? path + (path.includes("?") ? "&" : "?") + "adult=1" : path;
/** What the page says after an action. Empty: the page already shows the result (a toast or the changed button). */
const ACT_NOTICES: Record<string, string> = {
  settings: "",
  "notifications/read": "",
  follow: "",
  conversations: "",
  "subscriptions/checkout": "",
  "subscriptions/confirm": "You are subscribed. Enjoy the posts for subscribers.",
  "subscriptions/cancel": "Renewal is off. You keep access until the period ends.",
  "subscriptions/renew": "Renewal is on again.",
  "subscriptions/refund": "Your refund was recorded.",
  "creator/profile": "", // The creator setup shows its own result with the next steps.
};

export default function Experience({
  route,
  oauthProviders = [],
  pendingUsername,
  initial,
}: {
  route: string;
  /** Public creator pages, signed out: what the server already loaded, so the page arrives complete. */
  initial?: { creators?: Creator[]; profile?: ProfileData };
  oauthProviders?: { id: string; label: string }[];
  pendingUsername?: string;
}) {
  const router = useRouter();
  const [me, setMe] = useState<Account | null>(null),
    [data, setData] = useState<RouteData>(initial?.profile ? { profile: initial.profile } : {}),
    [creators, setCreators] = useState<Creator[]>(initial?.creators ?? []),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(!initial),
    [notice, setNotice] = useState(""),
    // A refused action (a taken username, for example) offers no Retry: that would reload the page and drop the form.
    [actionFailed, setActionFailed] = useState(false),
    [oauthError, setOauthError] = useState(""),
    [editing, setEditing] = useState<Post | null>(null),
    [comments, setComments] = useState<Record<string, Comment[]>>({});
  const confirm = useConfirm();
  const toast = useToast();
  const [reporting, setReporting] = useState<Post | null>(null);
  const [lead, setLead] = useState<string>(); // the event in Home's large picture, not repeated below it
  const [commentBusy, setCommentBusy] = useState("");
  useEffect(() => {
    if (route === "/home" && me?.settings?.measureReturns) {
      void fetch("/api/gate-events/home", { method: "POST", referrerPolicy: "no-referrer" }).catch(() => {});
    }
  }, [route, me?.id, me?.settings?.measureReturns]);
  const auth = AUTH_ROUTES.includes(route);
  const isCreator = me?.role === "CREATOR" || me?.role === "ADMIN";
  // Account pages render their own header card and loading state (components/account).
  const accountPage =
    auth ||
    route === "/settings" ||
    route === "/subscriptions" ||
    route === "/creator" ||
    route.startsWith("/creator/");
  // Reset route state while rendering when the route changes, so the loading effect sets no state synchronously
  // (react-hooks/set-state-in-effect). Initial state already matches a fresh route.
  const [loadedRoute, setLoadedRoute] = useState(route);
  if (loadedRoute !== route) {
    setLoadedRoute(route);
    setBusy(!initial);
    setError("");
    setActionFailed(false);
    setData(initial?.profile ? { profile: initial.profile } : {});
    if (initial?.creators) setCreators(initial.creators);
  }
  /** Loads the current route's data once the signed-in account (or null) is known. */
  async function loadFor(u: Account | null) {
    try {
      setOauthError(oauthErrorMessage());
      setMe(u);
      // CODE-009: only the creator directory pages use the creator list.
      if (["/creators", "/explore"].includes(route)) setCreators(await api<Creator[]>("creators"));
      if (route === "/creator/settings" && u?.role === "SUBSCRIBER") return;
      if (route === "/creator/posts/new") return; // Writing a post needs nothing but the member.
      if (route === "/creator/posts")
        setData({ feed: await api<Page<Post>>(withAdult("feed?mine=true")) });
      else if (route === "/messages" || route === "/creator/messages")
        setData({ conversations: await api<Conversation[]>("conversations") });
      else if (route.startsWith("/creator/"))
        setData({ dashboard: await api<DashboardDTO>("dashboard") });
      else if (["/home", "/feed", "/bookmarks"].includes(route))
        setData({
          feed: await api<Page<Post>>(
            withAdult(
              "feed" + (route === "/bookmarks" ? "?bookmarks=true" : ""),
            ),
          ),
        });
      else if (route === "/notifications")
        setData({
          notifications: await api<NotificationDTO[]>("notifications"),
        });
      else if (route === "/subscriptions")
        setData({
          subscriptions: await api<SubscriptionDTO[]>("subscriptions"),
        });
      else if (
        !auth &&
        ![
          "/",
          "/about",
          "/terms",
          "/privacy",
          "/creators",
          "/explore",
          "/settings",
        ].includes(route)
      )
        setData({
          profile: await api<ProfileData>(
            withAdult(
              "profile/" +
                route.split("/")[1] +
                (route.endsWith("/media") ? "?media=true" : ""),
            ),
          ),
        });
    } catch (e) {
      setError(String((e as Error).message));
    } finally {
      setBusy(false);
    }
  }
  const loadFailed = (e: unknown) => {
    setError(String((e as Error).message));
    setBusy(false);
  };
  /** Fetches the account, then the data for the current route. */
  const load = () => api<Account | null>("me").then(loadFor, loadFailed);
  // State is only set in promise callbacks, never synchronously in the effect body.
  const onAccount = useEffectEvent(loadFor);
  const onAccountError = useEffectEvent(loadFailed);
  const given = !!initial;
  useEffect(() => {
    // 18+ posts are opted into per tab, which the server cannot see.
    if (given && !adultOn()) return;
    api<Account | null>("me").then(onAccount, onAccountError);
  }, [route, given]);
  useEffect(() => {
    if (!["/messages", "/creator/messages", "/notifications"].includes(route))
      return;
    let live = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const poll = async () => {
      try {
        if (route === "/notifications") {
          const rows = await api<NotificationDTO[]>("notifications");
          if (live) setData((d) => ({ ...d, notifications: rows }));
        } else {
          const rows = await api<Conversation[]>("conversations");
          if (live) setData((d) => ({ ...d, conversations: rows }));
        }
      } catch {
        /* A transient poll failure leaves the last successful state visible. */
      }
    };
    // CODE-019: poll only while the tab is visible; refresh once on return.
    const start = () => {
      if (timer === undefined) timer = setInterval(poll, 7000);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        void poll();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [route]);
  /** Clears the page and loads it again (Retry, 18+ opt-in). */
  function reload() {
    setBusy(true);
    setError("");
    setData({});
    load();
  }
  async function act(path: string, d: unknown, options?: { quiet?: boolean }) {
    if (options?.quiet) {
      try {
        return await api(path, d);
      } catch {
        return undefined; // The next poll shows the real state; a background update never interrupts the page.
      }
    }
    setBusy(true);
    setError("");
    setActionFailed(false);
    setNotice(""); // An older "Saved" must not stay above a new error.
    try {
      const r = await api(path, d);
      setNotice(ACT_NOTICES[path] ?? "Saved successfully.");
      await load();
      return r;
    } catch (e) {
      setActionFailed(true);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  /** Updates one post in the feed or profile list in place (likes, saves, comment counts) without a page reload. */
  function patchPost(id: string, fn: (p: Post) => Post | null) {
    const apply = (pg?: Page<Post>) =>
      pg && { ...pg, items: pg.items.flatMap((x) => (x.id === id ? (fn(x) ?? []) : [x])) };
    setData((d) => ({
      ...d,
      feed: apply(d.feed),
      profile: d.profile && { ...d.profile, posts: apply(d.profile.posts)! },
    }));
  }
  async function toggleLike(p: Post) {
    patchPost(p.id, (x) => ({ ...x, liked: !p.liked, likeCount: x.likeCount + (p.liked ? -1 : 1) }));
    try {
      await api(withAdult("posts/" + p.id + "/like"), {});
    } catch (e) {
      patchPost(p.id, (x) => ({ ...x, liked: p.liked, likeCount: p.likeCount }));
      toast((e as Error).message, "error");
    }
  }
  async function toggleSave(p: Post) {
    try {
      await api(withAdult("posts/" + p.id + "/bookmark"), {});
      patchPost(p.id, (x) => (route === "/bookmarks" && p.bookmarked ? null : { ...x, bookmarked: !p.bookmarked }));
      toast(p.bookmarked ? "Removed from saved." : "Post saved.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  const creator = data.profile?.creator;
  const dashboard = data.dashboard;
  const postsPage = data.feed ?? data.profile?.posts;
  const redesigned =
    !!creator ||
    ["/explore", "/creators", "/notifications", "/messages", "/creator/messages", "/bookmarks"].includes(route);
  const emptyFeed = (
    <Card>
      <EmptyState
        art={route === "/bookmarks" ? "saved" : "post"}
        title={route === "/bookmarks" ? "No saved posts yet" : "No posts in your feed yet"}
        action={route === "/bookmarks" ? { label: "Browse feed", href: "/feed" } : { label: "Join a community", href: "/communities" }}
      >
        {route === "/bookmarks"
          ? "Tap the bookmark beside a post to save it here."
          : "Join a community in your city to see posts here. Meanwhile, check what's happening near you above."}
      </EmptyState>
    </Card>
  );
  const feed = (
    <>
      {(postsPage?.items ?? []).map((p) => {
        const mine = me?.id === p.author.id;
        const loadComments = async () => {
          try {
            setComments((c) => ({ ...c, [p.id]: c[p.id] ?? [] }));
            const rows = await api<Comment[]>(withAdult("comments/" + p.id));
            setComments((c) => ({ ...c, [p.id]: rows }));
          } catch (e) {
            setError((e as Error).message);
          }
        };
        const menu: MenuItem[] = [
          {
            label: "Report post",
            icon: <Flag size={18} />,
            onSelect: () => setReporting(p),
          },
          ...(mine
            ? ([
                "separator",
                { label: "Edit post", icon: <Pencil size={18} />, onSelect: () => setEditing(p) },
                {
                  label: "Delete post",
                  icon: <Trash2 size={18} />,
                  danger: true,
                  onSelect: async () => {
                    if (
                      await confirm({
                        title: "Delete this post?",
                        message: "It will be removed from your profile and every feed. This cannot be undone.",
                        confirmLabel: "Delete post",
                        danger: true,
                      })
                    ) {
                      try {
                        await api("posts/" + p.id + "/delete", {});
                        patchPost(p.id, () => null);
                        toast("Post deleted.", "success");
                      } catch (e) {
                        toast((e as Error).message, "error");
                      }
                    }
                  },
                },
              ] as MenuItem[])
            : []),
        ];
        return (
          <FeedPost
            key={p.id}
            postId={p.id}
            saved={p.bookmarked}
            onSave={me ? () => toggleSave(p) : undefined}
            author={p.author}
            authorHref={p.author.hasPage ? "/" + p.author.username : undefined}
            meta={
              <>
                <time suppressHydrationWarning dateTime={String(p.createdAt)} title={new Date(p.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })}>
                  {timeAgo(p.createdAt)}
                </time>
                <span aria-hidden="true">·</span>
                {p.visibility === "PUBLIC" ? (
                  <Globe size={12} aria-label="Public" />
                ) : (
                  <Lock size={12} aria-label="Subscribers only" />
                )}
              </>
            }
            badges={p.explicit ? <Badge tone="danger">18+</Badge> : undefined}
            text={p.ageGated ? null : (p.body ?? p.preview)}
            media={
              p.ageGated ? (
                <div className="locked locked--adult" role="group" aria-label="Age-restricted post">
                  <Lock aria-hidden="true" />
                  <b>This post is marked 18+</b>
                  <span>Its text and media stay hidden until you confirm your age for this browser tab.</span>
                  {me ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        sessionStorage.setItem(ADULT_KEY, "1");
                        reload();
                      }}
                    >
                      I am 18 or older, show 18+ posts
                    </Button>
                  ) : (
                    <Link href="/login">Sign in to confirm you are 18+</Link>
                  )}
                </div>
              ) : p.locked ? (
                <div className="locked" role="group" aria-label="Subscribers-only post">
                  <Lock aria-hidden="true" />
                  <b>A little something for the inner circle</b>
                  <span>Creator purchases are unavailable during launch.</span>
                  <Link href={"/" + p.author.username}>
                    View creator profile
                  </Link>
                </div>
              ) : p.media.length ? (
                p.media.map((m) => <MediaAttachment key={m.id} media={m} adult={p.explicit} />)
              ) : undefined
            }
            likeCount={p.likeCount}
            commentCount={p.commentCount}
            liked={p.liked}
            onLike={() => (me ? toggleLike(p) : router.push("/login"))}
            onComment={loadComments}
            // Only creators have a public page to link to.
            onShare={p.author.hasPage ? async () => {
              const r = await shareLink("/" + p.author.username + "/posts#post-" + p.id, p.author.name);
              if (r === "copied") toast("Link copied to clipboard.", "success");
            } : undefined}
            menu={me ? menu : undefined}
          >
            {comments[p.id] && (
              <section aria-label="Comments">
                {me && (
                  <form
                    className="post-comment-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const body = String(new FormData(form).get("comment")).trim();
                      if (!body) return;
                      setCommentBusy(p.id);
                      try {
                        await api(withAdult("posts/" + p.id + "/comments"), { body });
                        form.reset();
                        patchPost(p.id, (x) => ({ ...x, commentCount: x.commentCount + 1 }));
                        await loadComments();
                      } catch (err) {
                        toast((err as Error).message, "error");
                      } finally {
                        setCommentBusy("");
                      }
                    }}
                  >
                    <UIAvatar user={me} size={32} />
                    <input name="comment" required maxLength={1000} aria-label="Write a comment" placeholder="Write a comment..." autoFocus />
                    <Button type="submit" variant="ghost" size="sm" aria-label="Post comment" loading={commentBusy === p.id} icon={<SendHorizontal size={18} />} />
                  </form>
                )}
                {comments[p.id].length === 0 && <small>No comments yet. Be the first.</small>}
                {comments[p.id].map((c) => (
                  <div className="post-comment" key={c.id}>
                    <UIAvatar user={c.author} size={32} />
                    <div>
                      <div className="post-comment__bubble">
                        {c.author.hasPage ? <Link href={"/" + c.author.username}>{c.author.name}</Link> : <b>{c.author.name}</b>}
                        {c.body}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
                      <time className="post-comment__time" dateTime={String(c.createdAt)}>
                        {timeAgo(c.createdAt)}
                      </time>
                      {me && me.id !== c.author.id && (
                        <Button variant="ghost" size="sm" onClick={(event) => {
                          const input = event.currentTarget.closest("section")?.querySelector<HTMLInputElement>("input[name=comment]");
                          if (!input) return;
                          const prefix = "@" + c.author.username + " ";
                          if (!input.value.startsWith(prefix) && prefix.length + input.value.length <= input.maxLength)
                            input.value = prefix + input.value;
                          input.focus();
                          input.scrollIntoView({ block: "center" });
                        }}>Reply</Button>
                      )}
                      {me?.id === c.author.id && (
                        <Button variant="ghost" size="sm" onClick={async () => {
                          if (!(await confirm({
                            title: "Delete your comment?",
                            message: "This removes it for everyone and cannot be undone.",
                            confirmLabel: "Delete comment",
                            danger: true,
                          }))) return;
                          try {
                            const result = await api<{ removed: boolean }>(withAdult("posts/" + p.id + "/comments/" + c.id + "/delete"), {});
                            patchPost(p.id, (x) => ({ ...x, commentCount: Math.max(0, x.commentCount - 1) }));
                            await loadComments();
                            toast(result.removed ? "Comment deleted." : "Comment already removed.", "success");
                          } catch (error) {
                            toast((error as Error).message, "error");
                          }
                        }}>Delete</Button>
                      )}
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            )}
          </FeedPost>
        );
      })}
      {postsPage?.nextCursor && (
        <div className="mdp-load-more">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            try {
              const query =
                "cursor=" + encodeURIComponent(postsPage.nextCursor!);
              if (data.profile) {
                const next = await api<ProfileData>(
                  withAdult(
                    "profile/" +
                      data.profile.creator.username +
                      "?" +
                      query +
                      (route.endsWith("/media") ? "&media=true" : ""),
                  ),
                );
                setData({
                  ...data,
                  profile: {
                    ...data.profile,
                    posts: {
                      ...next.posts,
                      items: [...postsPage.items, ...next.posts.items],
                    },
                  },
                });
              } else {
                const next = await api<Page<Post>>(
                  withAdult(
                    "feed?" +
                      query +
                      (route === "/bookmarks"
                        ? "&bookmarks=true"
                        : route.startsWith("/creator/")
                          ? "&mine=true"
                          : ""),
                  ),
                );
                setData({
                  ...data,
                  feed: {
                    ...next,
                    items: [...postsPage.items, ...next.items],
                  },
                });
              }
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Load more posts
        </Button>
        </div>
      )}
    </>
  );
  // Sign-in, sign-up and the other auth steps stand alone (no top bar, left menu or bottom bar), like RAP's
  // sign-in page. AuthPanel carries its own logo link home and legal footer.
  if (auth)
    return (
      <div className="acc-standalone">
        {/* Phones show the card first, so the logo link home also sits on top there. */}
        <Link href="/" className="acc-standalone__brand" aria-label="Meet-Date-Party home">
          <BrandLogo size={32} /> Meet-Date-Party
        </Link>
        <main id="main-content">
          {notice && (
            <p role="status" className="notice">
              {notice}
            </p>
          )}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <AuthPanel
            route={route}
            act={act}
            setError={setError}
            oauthError={oauthError}
            oauthProviders={oauthProviders}
            pendingUsername={pendingUsername}
          />
        </main>
      </div>
    );
  return (
    <SocialShell
      user={me}
      authPending={busy && !me}
      activeRoute={route}
      onLogout={async () => {
        await api("auth/logout", {});
        router.push("/login");
        router.refresh();
      }}
    >
      {reporting && (
        <ReportPostDialog
          onClose={() => setReporting(null)}
          onSubmit={async (reason) => {
            await api("reports", { postId: reporting.id, reason });
            setReporting(null);
            toast("Thanks. Our moderators will review this post.", "success");
          }}
        />
      )}
      {me && !me.emailVerified && (
        <p className="notice">
          Verify your email to publish, subscribe, or send messages.{" "}
          <Link href="/settings">Email settings</Link>
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {error && ["/home", "/feed", "/bookmarks"].includes(route) && !postsPage && !busy ? (
        <Card>
          <ErrorState title="We couldn't load posts" onRetry={reload}>
            {error}
          </ErrorState>
        </Card>
      ) : error && !actionFailed ? (
        <ErrorState
          title="We couldn't load this page"
          onRetry={reload}
          actions={!me ? <Link href="/login">Sign in</Link> : undefined}
        >
          {error}
        </ErrorState>
      ) : error && (
        <div role="alert" className="error">
          {error}
          {!me && <Link href="/login"> Sign in</Link>}
        </div>
      )}
      {(route === "/creator" || route.startsWith("/creator/")) && <StudioHead route={route} creator={isCreator} />}
      {(route === "/explore" || route === "/creators") && (!error || creators.length > 0) && (
        <CreatorsPage creators={creators} loading={busy} />
      )}
      {busy && !["/home", "/feed", "/bookmarks"].includes(route) && !accountPage && !redesigned && (
        <div role="status" aria-label="Loading">
          <PostSkeleton count={2} />
        </div>
      )}
      {/* Until the screen (and its own heading) has loaded, the server HTML still names the page. */}
      {(((route === "/home" || route === "/settings") && !me) || (route === "/subscriptions" && (busy || !data.subscriptions))) && (
        <h1 className="sr-only">{routeHeading(route)}</h1>
      )}
      {busy && accountPage && !data.dashboard && !data.subscriptions && !(route === "/settings" && me) && !route.startsWith("/creator/posts") && (
        <AccountSkeleton />
      )}
      {["/home", "/feed"].includes(route) && me && (
        <>
          <h1 className="sr-only">{route === "/home" ? "Home" : "Feed"}</h1>
          {route === "/home" && <HomeHero onPick={setLead} />}
          <PostPrompt id="composer" user={me} prompt={`What's on your mind, ${me.name.split(" ")[0]}?`} href="/creator/posts/new" actions={POST_STARTERS} />
          {/* Home order as agreed: what matters now, composer, first steps, the stories row, then what is on. */}
          {route === "/home" && <FirstSteps />}
          {route === "/home" && <HomeStories />}
          {route === "/home" && <HomeForYou skip={lead} />}
          {route === "/home" && <HomeExtras stories={false} communities={false} />}
          {route === "/home" && <WebPostsBlock signedIn limit={4} />}
          {route === "/feed" && (
            <nav className="mdp-chips feed-sources" aria-label="Feed">
              <Link className="mdp-chip mdp-on" href="/feed" aria-current="page">Members</Link>
              <Link className="mdp-chip" href="/discover/web" prefetch={false}>From around the web</Link>
            </nav>
          )}
          {route === "/home" && postsPage && postsPage.items.length > 0 && (
            <h2 className="feed-heading">Latest posts</h2>
          )}
        </>
      )}
      {["/home", "/feed"].includes(route) && busy && !postsPage && <PostSkeleton count={2} />}
      {["/home", "/feed"].includes(route) && !busy && postsPage && postsPage.items.length === 0 && emptyFeed}
      {route === "/creator/posts/new" && me && <PostComposer me={me} creator={isCreator} />}
      {creator ? (
        <ProfilePage creator={creator} me={me} route={route} busy={busy} act={act}>
          {!busy && postsPage?.items.length === 0 && (
            <Card>
              <EmptyState art="post" title="No posts yet">
                {creator.name} has not posted anything here yet.
              </EmptyState>
            </Card>
          )}
          {feed}
        </ProfilePage>
      ) : route === "/creator/posts" ? (
        me && (
          <YourPosts page={postsPage} creator={isCreator} username={me.role === "CREATOR" ? me.username : undefined}>
            <PostPrompt id="composer" user={me} prompt={`What's on your mind, ${me.name.split(" ")[0]}?`} href="/creator/posts/new" actions={POST_STARTERS} />
            {busy && !postsPage && <PostSkeleton count={2} />}
            {feed}
          </YourPosts>
        )
      ) : route === "/bookmarks" ? (
        <div className="mdp-fill">
          <SavedHeader active="posts" counts={{ posts: postsPage?.items.length ?? 0 }} />
          {busy && !postsPage && <PostSkeleton count={2} />}
          {!busy && postsPage?.items.length === 0 && emptyFeed}
          <div className="saved-reading">
            {!!postsPage?.items.length && <div className="saved-stream">{feed}</div>}
            {postsPage && postsPage.items.length < 2 && (
              <aside className="saved-stream">
                {!!postsPage.items.length && <Link className="saved-more" href="/feed">Find more posts to save →</Link>}
                <SuggestedCreators />
              </aside>
            )}
          </div>
        </div>
      ) : (
        feed
      )}
      {editing && me && (
        <Modal open onClose={() => setEditing(null)} title="Edit post">
          <PostComposer
            key={editing.id}
            me={me}
            initial={editing}
            creator={isCreator}
            onDone={() => {
              setEditing(null);
              toast("Your changes are live.", "success");
              void load();
            }}
          />
        </Modal>
      )}
      {route === "/settings" && me && <SettingsPage me={me} act={act} setError={setError} />}
      {route === "/creator/settings" && <StudioSettings me={me} dashboard={dashboard} act={act} />}
      {(route === "/creator" || route.startsWith("/creator/")) && dashboard && (
        <StudioDashboard route={route} dashboard={dashboard} />
      )}
      {route === "/subscriptions" && !busy && data.subscriptions && <SubscriptionsPage rows={data.subscriptions} act={act} />}
      {route === "/notifications" && (!error || data.notifications) && <NotificationsPage rows={data.notifications} act={act} />}
      {(route === "/messages" || route === "/creator/messages") && (!error || data.conversations) && (
        <MessagesPage rows={data.conversations ?? []} me={me} act={act} loading={busy} />
      )}
      <footer className="legal">
        <FooterUpdates />
        <Link href="/pricing">Pricing</Link>
        {LEGAL_LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            {l.label}
          </Link>
        ))}
        <span>© Meet-Date-Party</span>
      </footer>
    </SocialShell>
  );
}
