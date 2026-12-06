"use client";

import { HomeForYou } from "@/components/onboarding/home-for-you";
import { useEffect, useEffectEvent, useState, useRef } from "react";
import Link from "next/link";
import { LEGAL_LINKS } from "@/lib/legal";
import { SocialShell } from "./social-shell";
import { MediaAttachment } from "./media-attachment";
import { api as request } from "@/lib/client";
import { oauthErrorMessage } from "@/lib/auth-messages";
import { Composer, AdminPanel } from "./workspace-forms";
import { useRouter } from "next/navigation";
import { CreatorsPage } from "./pages/creators-page";
import { NotificationsPage } from "./pages/notifications-page";
import { MessagesPage } from "./pages/messages-page";
import { ProfilePage } from "./pages/profile-page";
import { BookmarksPage } from "./pages/bookmarks-page";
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
import {
  Avatar as UIAvatar,
  Badge,
  Button,
  Card,
  Composer as PostPrompt,
  EmptyState,
  FeedPost,
  PostSkeleton,
  shareLink,
  type MenuItem,
} from "./ui";
import {
  Bell,
  Bookmark,
  Lock,
  Sparkles,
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
  AdminDTO,
  NotificationDTO,
  SubscriptionDTO,
  Conversation,
  ActResult,
} from "@/lib/types";
type ProfileData = { creator: Creator; posts: Page<Post> };
type RouteData = {
  feed?: Page<Post>;
  profile?: ProfileData;
  dashboard?: DashboardDTO;
  admin?: AdminDTO;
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
export default function Experience({
  route,
  oauthProviders = [],
  pendingUsername,
}: {
  route: string;
  oauthProviders?: { id: string; label: string }[];
  pendingUsername?: string;
}) {
  const router = useRouter();
  const [me, setMe] = useState<Account | null>(null),
    [data, setData] = useState<RouteData>({}),
    [creators, setCreators] = useState<Creator[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [notice, setNotice] = useState(""),
    [oauthError, setOauthError] = useState(""),
    [editing, setEditing] = useState<Post | null>(null),
    [comments, setComments] = useState<Record<string, Comment[]>>({});
  const title =
    route === "/"
      ? "Your people. Your space."
      : (route.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ??
        "Home");
  const modalRef = useRef<HTMLDialogElement>(null);
  const [dialog, setDialog] = useState<{
    label: string;
    resolve: (v: string | null) => void;
    confirmOnly?: boolean;
  } | null>(null);
  function ask(label: string, confirmOnly = false) {
    return new Promise<string | null>((resolve) =>
      setDialog({ label, resolve, confirmOnly }),
    );
  }
  useEffect(() => {
    if (dialog && !modalRef.current?.open) modalRef.current?.showModal();
  }, [dialog]);
  const auth = AUTH_ROUTES.includes(route);
  // Account pages render their own header card and loading state (components/account).
  const accountPage =
    auth ||
    route === "/settings" ||
    route === "/subscriptions" ||
    route === "/creator" ||
    route.startsWith("/creator/") ||
    route.startsWith("/admin");
  // Reset route state while rendering when the route changes, so the loading effect sets no state synchronously
  // (react-hooks/set-state-in-effect). Initial state already matches a fresh route.
  const [loadedRoute, setLoadedRoute] = useState(route);
  if (loadedRoute !== route) {
    setLoadedRoute(route);
    setBusy(true);
    setError("");
    setData({});
  }
  /** Loads the current route's data once the signed-in account (or null) is known. */
  async function loadFor(u: Account | null) {
    try {
      setOauthError(oauthErrorMessage());
      setMe(u);
      setCreators(await api<Creator[]>("creators"));
      if (route === "/creator/settings" && u?.role === "SUBSCRIBER") return;
      if (route.startsWith("/creator/posts"))
        setData({ feed: await api<Page<Post>>(withAdult("feed?mine=true")) });
      else if (route === "/messages" || route === "/creator/messages")
        setData({ conversations: await api<Conversation[]>("conversations") });
      else if (route.startsWith("/creator/"))
        setData({ dashboard: await api<DashboardDTO>("dashboard") });
      else if (route.startsWith("/admin"))
        setData({ admin: await api<AdminDTO>("admin") });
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
          "/search",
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
  useEffect(() => {
    api<Account | null>("me").then(onAccount, onAccountError);
  }, [route]);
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
  async function act(path: string, d: unknown) {
    setBusy(true);
    setError("");
    try {
      const r = await api(path, d);
      setNotice(
        path.startsWith("subscriptions/")
          ? "Sandbox subscription update recorded. No real money was moved."
          : "Saved successfully.",
      );
      await load();
      return r;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const creator = data.profile?.creator;
  const dashboard = data.dashboard;
  const postsPage = data.feed ?? data.profile?.posts;
  const redesigned =
    !!creator ||
    ["/explore", "/creators", "/search", "/notifications", "/messages", "/creator/messages", "/bookmarks"].includes(route);
  const feed = (
    <>
      {(postsPage?.items ?? []).map((p) => {
        const mine = me?.id === p.author.id;
        const loadComments = async () => {
          try {
            setComments((c) => ({ ...c, [p.id]: c[p.id] ?? [] }));
            const rows = await api<Comment[]>("comments/" + p.id);
            setComments((c) => ({ ...c, [p.id]: rows }));
          } catch (e) {
            setError((e as Error).message);
          }
        };
        const menu: MenuItem[] = [
          {
            label: p.bookmarked ? "Remove from saved" : "Save post",
            icon: <Bookmark size={18} />,
            onSelect: () => act("posts/" + p.id + "/bookmark", {}),
          },
          {
            label: "Report post",
            icon: <Flag size={18} />,
            onSelect: async () => {
              const reason = await ask("Describe the concern (at least 10 characters)");
              if (reason) act("reports", { postId: p.id, reason });
            },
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
                    if (await ask("Delete this post?", true)) await act("posts/" + p.id + "/delete", {});
                  },
                },
              ] as MenuItem[])
            : []),
        ];
        return (
          <FeedPost
            key={p.id}
            author={p.author}
            authorHref={"/" + p.author.username}
            meta={
              <>
                <span>{timeAgo(p.createdAt)}</span>
                <span aria-hidden="true">·</span>
                {p.visibility === "PUBLIC" ? (
                  <Globe size={12} aria-label="Public" />
                ) : (
                  <Lock size={12} aria-label="Subscribers only" />
                )}
              </>
            }
            badges={p.explicit ? <Badge tone="danger">18+</Badge> : undefined}
            text={p.body ?? p.preview}
            media={
              p.ageGated ? (
                <div className="locked" role="group" aria-label="Age-restricted post">
                  <Lock />
                  <b>This post is marked 18+</b>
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
                <div className="locked">
                  <Lock />
                  <b>A little something for the inner circle</b>
                  {p.ppvPriceCents ? <span>Unlock once for €{(p.ppvPriceCents / 100).toFixed(2)}</span> : null}
                  {p.tier ? (
                    <span>
                      Included in {p.tier.name} (€{(p.tier.priceCents / 100).toFixed(2)}/mo)
                    </span>
                  ) : null}
                  <Link href={"/" + p.author.username}>
                    {p.ppvPriceCents || p.tier ? "See unlock options" : "Subscribe to unlock"}
                  </Link>
                </div>
              ) : p.media.length ? (
                p.media.map((m) => <MediaAttachment key={m.id} media={m} />)
              ) : undefined
            }
            likeCount={p.likeCount}
            commentCount={p.commentCount}
            liked={p.liked}
            onLike={() => act("posts/" + p.id + "/like", {})}
            onComment={loadComments}
            onShare={async () => {
              const r = await shareLink("/" + p.author.username + "/posts", p.author.name);
              if (r === "copied") setNotice("Link copied to clipboard.");
            }}
            menu={me ? menu : undefined}
          >
            {comments[p.id] && (
              <section aria-label="Comments">
                {comments[p.id].length === 0 && <small>No comments yet. Be the first.</small>}
                {comments[p.id].map((c) => (
                  <div className="post-comment" key={c.id}>
                    <UIAvatar user={c.author} size={32} />
                    <div className="post-comment__bubble">
                      <b>{c.author.name}</b>
                      {c.body}
                    </div>
                  </div>
                ))}
                {me && (
                  <form
                    className="post-comment-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const body = String(new FormData(e.currentTarget).get("comment"));
                      await act("posts/" + p.id + "/comments", { body });
                      await loadComments();
                    }}
                  >
                    <UIAvatar user={me} size={32} />
                    <input name="comment" required maxLength={1000} aria-label="Write a comment" placeholder="Write a comment..." />
                    <Button type="submit" variant="ghost" size="sm" aria-label="Post comment" icon={<SendHorizontal size={18} />} />
                  </form>
                )}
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
      {dialog && (
        <div className="modal-backdrop">
          <dialog
            ref={modalRef}
            aria-modal="true"
            aria-labelledby="dialog-title"
            onCancel={() => {
              dialog.resolve(null);
              setDialog(null);
            }}
          >
            <h2 id="dialog-title">{dialog.label}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                dialog.resolve(
                  dialog.confirmOnly
                    ? "yes"
                    : String(new FormData(e.currentTarget).get("answer")),
                );
                setDialog(null);
              }}
            >
              {!dialog.confirmOnly && (
                <label>
                  Response
                  <input autoFocus required name="answer" />
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  dialog.resolve(null);
                  setDialog(null);
                }}
              >
                Cancel
              </button>{" "}
              <button className="primary">Confirm</button>
            </form>
          </dialog>
        </div>
      )}
      {!["/home", "/feed"].includes(route) && !accountPage && !redesigned && (
      <header>
        <div>
          <small>MAKE ROOM FOR INSPIRATION</small>
          <h1>{title}</h1>
        </div>
        <Link className="icon" href="/notifications">
          <Bell size={22} />
        </Link>
      </header>
      )}
      {me && !me.emailVerified && !auth && (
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
      {error && (
        <div role="alert" className="error">
          {error} <button onClick={reload}>Retry</button>
          {!me && <Link href="/login"> Sign in</Link>}
        </div>
      )}
      {(route === "/creator" || route.startsWith("/creator/")) && <StudioHead route={route} />}
      {auth && (
        <AuthPanel
          route={route}
          act={act}
          setError={setError}
          oauthError={oauthError}
          oauthProviders={oauthProviders}
          pendingUsername={pendingUsername}
        />
      )}
      {["/explore", "/creators", "/search"].includes(route) && <CreatorsPage creators={creators} loading={busy} />}
      {busy && !["/home", "/feed", "/bookmarks"].includes(route) && !accountPage && !redesigned && <div className="skeleton">Loading…</div>}
      {busy && accountPage && !auth && !data.dashboard && !data.admin && !data.subscriptions && !(route === "/settings" && me) && !route.startsWith("/creator/posts") && (
        <AccountSkeleton />
      )}
      {["/home", "/feed"].includes(route) && me && (
        <>
          {route === "/home" && <HomeStories />}
          {route === "/home" && <HomeForYou />}
          <PostPrompt
            id="composer"
            user={me}
            prompt={me.role === "CREATOR" || me.role === "ADMIN" ? undefined : "Want to share posts and photos? Become a creator"}
            href={me.role === "CREATOR" || me.role === "ADMIN" ? "/creator/posts/new" : "/creator/settings"}
            actions={[
              {
                label: "Photo/video",
                icon: <ImageIcon size={22} />,
                color: "#16a34a",
                href: me.role === "CREATOR" || me.role === "ADMIN" ? "/creator/posts/new" : "/creator/settings",
              },
              { label: "Event", icon: <CalendarDays size={22} />, color: "#ea580c", href: "/events/new" },
              { label: "Go together", icon: <Handshake size={22} />, color: "#e11d48", href: "/go-together/new" },
            ]}
          />
          {route === "/home" && <HomeExtras stories={false} communities={false} />}
        </>
      )}
      {["/home", "/feed", "/bookmarks"].includes(route) && busy && !postsPage && <PostSkeleton count={2} />}
      {["/home", "/feed", "/bookmarks"].includes(route) && !busy && postsPage && postsPage.items.length === 0 && (
        <Card>
          <EmptyState
            icon={<Sparkles size={28} />}
            title={route === "/bookmarks" ? "Nothing saved yet" : "No posts in your feed yet"}
            action={route === "/bookmarks" ? { label: "Browse events", href: "/events" } : { label: "Join a community", href: "/communities" }}
          >
            {route === "/bookmarks"
              ? "Save posts to find them here later, or browse what's on this week."
              : "Join a community in your city to see posts here. Meanwhile, check what's happening near you above."}
          </EmptyState>
        </Card>
      )}
      {creator ? (
        <ProfilePage creator={creator} me={me} route={route} busy={busy} act={act} ask={ask}>
          {!busy && postsPage?.items.length === 0 && (
            <Card>
              <EmptyState icon={<Sparkles size={28} />} title="No posts yet">
                {creator.name} has not posted anything here yet.
              </EmptyState>
            </Card>
          )}
          {feed}
        </ProfilePage>
      ) : route === "/bookmarks" ? (
        <BookmarksPage count={postsPage?.items.length}>{feed}</BookmarksPage>
      ) : (
        feed
      )}
      {route === "/creator/posts/new" && <Composer act={act} />}{" "}
      {editing && (
        <section className="panel">
          <button onClick={() => setEditing(null)}>Close editor</button>
          <Composer key={editing.id} act={act} initial={editing} />
        </section>
      )}
      {route === "/settings" && me && <SettingsPage me={me} act={act} setError={setError} />}
      {route === "/creator/settings" && <StudioSettings dashboard={dashboard} act={act} />}
      {(route === "/creator" || route.startsWith("/creator/")) && dashboard && (
        <StudioDashboard route={route} dashboard={dashboard} />
      )}
      {route === "/subscriptions" && !busy && <SubscriptionsPage rows={data.subscriptions} act={act} />}
      {route === "/notifications" && <NotificationsPage rows={data.notifications} act={act} />}
      {(route === "/messages" || route === "/creator/messages") && (
        <MessagesPage rows={data.conversations ?? []} me={me} act={act} loading={busy} />
      )}
      {route.startsWith("/admin") && data.admin && (
        <AdminPanel route={route} data={data.admin} act={act} />
      )}
      <footer className="legal">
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
