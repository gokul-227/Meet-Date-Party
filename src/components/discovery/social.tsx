"use client";
// Videos (vertical snap feed), saved items, and group chats.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/client";
import type { ModuleProps } from "./router";
import { ChatPanel } from "./soc-chat";
import { Bookmark, CalendarDays, Handshake, Store, UsersRound } from "lucide-react";
import { Button, Card, Chip, EmptyState, ErrorState, ListSkeleton, PillRow, useToast } from "@/components/ui";
import "@/components/pages/pages.css";
import { Empty, ErrorBox, SignInPrompt, Skeleton, type UserCard, ago, label, useAction, useApi, when } from "./soc-ui";

export function SocialModule(props: ModuleProps) {
  const [head, a] = props.segments;
  if (!props.me) return <SignInPrompt what={head === "videos" ? "watch videos" : head === "saved" ? "see your saved items" : "use chats"} />;
  if (head === "videos") return <Videos />;
  if (head === "saved") return <Saved />;
  if (head === "chats" && a) return <ChatPanel conversationId={a} />;
  return <Chats />;
}

// ── Videos ──
type FeedItem = { id: string; author: UserCard; body: string | null; media: { id: string; mime: string }[]; likeCount: number; commentCount: number; liked: boolean; createdAt: string };

function Videos() {
  const [items, setItems] = useState<FeedItem[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [done, setDone] = useState(false);
  async function load(c: string | null) {
    setLoading(true);
    try {
      const r = await api<{ items: FeedItem[]; nextCursor: string | null }>(`social/videos${c ? `?cursor=${c}` : ""}`);
      setItems((x) => [...x, ...r.items.filter((i) => !x.some((y) => y.id === i.id))]);
      setCursor(r.nextCursor);
      if (!r.nextCursor) setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let live = true;
    api<{ items: FeedItem[]; nextCursor: string | null }>("social/videos")
      .then((r) => {
        if (!live) return;
        setItems(r.items);
        setCursor(r.nextCursor);
        if (!r.nextCursor) setDone(true);
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);
  if (loading && !items.length) return <Skeleton />;
  if (error && !items.length) return <ErrorBox error={error} onRetry={() => load(null)} />;
  if (!items.length)
    return (
      <Empty title="No videos yet">Videos appear here when creators you can access publish posts with video. Follow or subscribe to creators to fill your feed.</Empty>
    );
  return (
    <div className="soc-videos" aria-label="Videos">
      {items.map((it) => (
        <VideoCard key={it.id} item={it} />
      ))}
      <div className="soc-video-end">
        {done ? (
          <p className="mdp-muted">You’re all caught up.</p>
        ) : (
          <button className="mdp-btn" disabled={loading} onClick={() => load(cursor)}>
            {loading ? "Loading…" : "Load more videos"}
          </button>
        )}
      </div>
    </div>
  );
}

function VideoCard({ item }: { item: FeedItem }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [liked, setLiked] = useState(item.liked),
    [likes, setLikes] = useState(item.likeCount),
    [showComments, setShowComments] = useState(false),
    [shared, setShared] = useState(false),
    [muted, setMuted] = useState(true);
  const act = useAction();
  const video = item.media.find((m) => m.mime.startsWith("video/"))!;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && e.intersectionRatio > 0.6) el.play().catch(() => {});
        else el.pause();
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  async function like() {
    const r = await act.run<{ active: boolean }>(`posts/${item.id}/like`);
    if (r) {
      setLiked(r.active);
      setLikes((n) => n + (r.active ? 1 : -1));
    }
  }
  async function share() {
    if (await act.run("social/share", { postId: item.id, body: "" })) setShared(true);
  }
  return (
    <article className="soc-video" aria-label={`Video by ${item.author.name}`}>
      <video ref={ref} src={`/api/media/${video.id}`} muted={muted} loop playsInline preload="metadata" onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play() : e.currentTarget.pause())} />
      <div className="soc-video-info">
        <div className="soc-row">
          <Avatar user={item.author} />
          <Link href={`/${item.author.username}`} className="soc-video-author">
            {item.author.name}
          </Link>
        </div>
        {item.body && <p>{item.body}</p>}
      </div>
      <div className="soc-video-actions">
        <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"}>
          {muted ? "🔇" : "🔊"}
        </button>
        <button type="button" onClick={like} aria-pressed={liked} disabled={act.busy} aria-label={`Like, ${likes}`}>
          {liked ? "❤️" : "🤍"}
          <small>{likes}</small>
        </button>
        <button type="button" onClick={() => setShowComments((s) => !s)} aria-expanded={showComments} aria-label={`Comments, ${item.commentCount}`}>
          💬<small>{item.commentCount}</small>
        </button>
        <button type="button" onClick={share} disabled={act.busy || shared} aria-label={shared ? "Shared" : "Share to your profile"}>
          {shared ? "✅" : "↗️"}
          <small>{shared ? "Shared" : "Share"}</small>
        </button>
      </div>
      {act.error && <div className="mdp-error soc-video-err">{act.error}</div>}
      {showComments && <Comments postId={item.id} />}
    </article>
  );
}

function Comments({ postId }: { postId: string }) {
  const { data, error, loading, reload } = useApi<{ id: string; body: string; author: UserCard; createdAt: string }[]>(`comments/${postId}`);
  const act = useAction();
  const [text, setText] = useState("");
  return (
    <div className="soc-comments">
      {loading ? <Skeleton rows={1} /> : error ? <ErrorBox error={error} /> : !data?.length ? <p className="mdp-muted">No comments yet.</p> : null}
      {data?.map((c) => (
        <div key={c.id} className="soc-row soc-line">
          <Avatar user={c.author} />
          <div>
            <strong>{c.author.name}</strong> <span className="mdp-muted">{ago(c.createdAt)}</span>
            <div>{c.body}</div>
          </div>
        </div>
      ))}
      <form
        className="soc-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act.run(`posts/${postId}/comments`, { body: text })) {
            setText("");
            reload();
          }
        }}
      >
        <label className="soc-sr" htmlFor={`c-${postId}`}>
          Comment
        </label>
        <input id={`c-${postId}`} className="soc-input soc-grow" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" />
        <button className="mdp-btn mdp-primary" disabled={act.busy || !text.trim()}>
          Post
        </button>
      </form>
      <ErrorBox error={act.error} />
    </div>
  );
}

// ── Saved ──
type SavedData = {
  events: { id: string; slug: string; title: string; startsAt: string; venueName: string; city: { name: string } }[];
  venues: { id: string; slug: string; name: string; category: string; city: { name: string } }[];
  communities: { id: string; slug: string; name: string; category: string; memberCount: number }[];
  outings: { id: string; title: string; startsAt: string; status: string; kind: string; city: { name: string } }[];
  bookmarks: number;
};
const SAVED_TABS = [
  ["all", "All", Bookmark],
  ["EVENT", "Events", CalendarDays],
  ["VENUE", "Places", Store],
  ["COMMUNITY", "Communities", UsersRound],
  ["OUTING", "Outings", Handshake],
] as const;
function Saved() {
  const { data, error, loading, reload } = useApi<SavedData>("saved");
  const act = useAction();
  const toast = useToast();
  const [tab, setTab] = useState<(typeof SAVED_TABS)[number][0]>("all");
  const [removed, setRemoved] = useState<string[]>([]);
  const head = (sub: string) => (
    <Card pad className="pg-head">
      <div className="pg-head__row">
        <span className="pg-head__icon" aria-hidden="true">
          <Bookmark size={22} />
        </span>
        <div>
          <h1>Saved</h1>
          <p>{sub}</p>
        </div>
      </div>
    </Card>
  );
  if (loading && !data)
    return (
      <div className="pg-stack pg-saved-page">
        {head("Events, places, communities and outings you saved.")}
        <Card pad aria-busy="true">
          <ListSkeleton rows={4} />
        </Card>
      </div>
    );
  if (error || !data)
    return (
      <div className="pg-stack pg-saved-page">
        {head("Events, places, communities and outings you saved.")}
        <Card>
          <ErrorState title="We couldn't load your saved items" onRetry={reload}>
            {error || "Please try again."}
          </ErrorState>
        </Card>
      </div>
    );
  async function unsave(targetType: string, targetId: string, title: string) {
    if (await act.run("saved/toggle", { targetType, targetId })) {
      setRemoved((r) => [...r, targetType + targetId]);
      toast(`Removed “${title}” from saved.`, "success");
    } else toast("Could not remove it. Please try again.", "error");
  }
  const all: { type: string; id: string; href: string; title: string; sub: string }[] = [
    ...data.events.map((e) => ({ type: "EVENT", id: e.id, href: `/events/${e.slug}`, title: e.title, sub: `${when(e.startsAt)} · ${[e.venueName, e.city?.name].filter(Boolean).join(", ")}` })),
    ...data.venues.map((v) => ({ type: "VENUE", id: v.id, href: `/venues/${v.slug}`, title: v.name, sub: [label(v.category), v.city?.name].filter(Boolean).join(" · ") })),
    ...data.communities.map((c) => ({ type: "COMMUNITY", id: c.id, href: `/communities/${c.slug}`, title: c.name, sub: `${label(c.category)} · ${c.memberCount} members` })),
    ...data.outings.map((o) => ({ type: "OUTING", id: o.id, href: `/outings/${o.id}`, title: o.title, sub: `${when(o.startsAt)} · ${o.city.name} · ${o.status.toLowerCase()}` })),
  ].filter((r) => !removed.includes(r.type + r.id));
  const rows = all.filter((r) => tab === "all" || r.type === tab);
  const icon = (t: string) => {
    const I = SAVED_TABS.find(([k]) => k === t)?.[2] ?? Bookmark;
    return <I size={18} />;
  };
  return (
    <div className="pg-stack pg-saved-page">
      {head(`${all.length} saved item${all.length === 1 ? "" : "s"}. Only you can see these.`)}
      <Card pad>
        <PillRow label="Filter saved items">
          {SAVED_TABS.map(([t, name]) => {
            const n = t === "all" ? all.length : all.filter((r) => r.type === t).length;
            return (
              <Chip key={t} active={tab === t} onClick={() => setTab(t)}>
                {name} {n ? `· ${n}` : ""}
              </Chip>
            );
          })}
        </PillRow>
        <Link className="pg-saved__posts" href="/bookmarks">
          <Bookmark size={16} aria-hidden="true" /> Saved posts ({data.bookmarks})
        </Link>
      </Card>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Bookmark size={28} />} title={tab === "all" ? "Nothing saved yet" : "Nothing saved here yet"} action={{ label: "Browse events", href: "/events" }}>
            Tap Save on events, places, communities and outings to collect them here.
          </EmptyState>
        </Card>
      ) : (
        <Card>
          <ul className="pg-results__list pg-saved__list">
            {rows.map((r) => (
              <li key={r.type + r.id}>
                <Link href={r.href}>
                  <span className="pg-results__icon" aria-hidden="true">
                    {icon(r.type)}
                  </span>
                  <span>
                    <strong>{r.title}</strong>
                    <small>{r.sub}</small>
                  </span>
                </Link>
                <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => unsave(r.type, r.id, r.title)} aria-label={`Remove ${r.title} from saved`}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ── Chats ──
type ChatItem = { id: string; kind: string; title: string; link: string | null; members: number; last: { body: string; at: string; sender: UserCard } | null; unread: number };
function Chats() {
  const { data, error, loading, reload } = useApi<{ items: ChatItem[] }>("chats");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unreadCount = data?.items.filter((c) => c.unread > 0).length ?? 0;
  const shown = (data?.items ?? []).filter((c) => filter === "all" || c.unread > 0);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 15000);
    return () => clearInterval(t);
  }, [reload]);
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <h1>Group chats</h1>
          <p className="mdp-muted">Outing, event and community chats. Direct messages live in <Link href="/messages">Messages</Link>.</p>
        </div>
      </header>
      <div className="mdp-chips" role="group" aria-label="Filter chats">
        <button type="button" className="mdp-chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          All ({data?.items.length ?? 0})
        </button>
        <button type="button" className="mdp-chip" aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>
          Unread ({unreadCount})
        </button>
      </div>
      {filter === "unread" && data && !shown.length && <p className="mdp-muted">You’re all caught up.</p>}
      {loading && !data ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty title="No group chats yet">
          Chats open when you are accepted into an <Link href="/go-together">outing</Link>, join a <Link href="/communities">community</Link> chat, or join the chat of an event you’re going to.
        </Empty>
      ) : (
        <ul className="soc-list">
          {shown.map((c) => (
            <li key={c.id}>
              <Link className="mdp-card soc-row soc-chat-item" href={`/chats/${c.id}`}>
                <span className="soc-chat-icon" aria-hidden="true">
                  {c.kind === "OUTING" ? "🚶" : c.kind === "EVENT" ? "🎟️" : "👥"}
                </span>
                <span className="soc-grow">
                  <strong>{c.title || "Group chat"}</strong>
                  <span className="mdp-muted soc-block">
                    {c.last ? `${c.last.sender.name}: ${c.last.body.slice(0, 80)}` : `${label(c.kind)} chat · ${c.members} members`}
                  </span>
                </span>
                {c.last && <span className="mdp-muted">{ago(c.last.at)}</span>}
                {c.unread > 0 && <span className="soc-unread" aria-label={`${c.unread} unread`}>{c.unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
