"use client";
// Videos (vertical snap feed), saved items, and group chats.
import { HeadArt } from "@/components/artwork/head-art";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/client";
import type { ModuleProps } from "./router";
import { ChatPanel } from "./soc-chat";
import { Bookmark, CalendarDays, Check, Clapperboard, FileText, Handshake, Heart, MessageCircle, MessagesSquare, Share2, Store, Ticket, UsersRound, Volume2, VolumeX } from "lucide-react";
import { Button, Card, Chip, EmptyState, ErrorState, ListSkeleton, PillRow, useToast } from "@/components/ui";
import { GateButton } from "@/components/auth-gate";
import { EmptyArt } from "@/components/artwork/empty-art";
import { RemoteImg } from "@/components/remote-img";
import { SuggestedCommunities, SuggestedCreators, SuggestedEvents } from "@/components/suggestions";
import { communityCover, eventCover, outingCover, venueCover } from "@/lib/media/covers";
import { memberText } from "@/lib/official";
import "@/components/pages/pages.css";
import { ErrorBox, SignInPrompt, Skeleton, type UserCard, ago, label, useAction, useApi, when } from "./soc-ui";

export function SocialModule(props: ModuleProps) {
  const [head, a] = props.segments;
  if (!props.me && head === "videos") return <VideosVisitor />;
  if (!props.me) return <SignInPrompt what={head === "saved" ? "see your saved items" : "use chats"} headingLevel={1} />;
  if (head === "videos") return <Videos />;
  if (head === "saved") return <Saved />;
  if (head === "chats" && a) return <ChatPanel conversationId={a} asPage />;
  return <Chats />;
}

// ── Videos ──
type FeedItem = { id: string; author: UserCard; body: string | null; media: { id: string; mime: string }[]; likeCount: number; commentCount: number; liked: boolean; createdAt: string };

/** Videos come from the creators a member follows, so a visitor gets the way there instead of a locked door. */
function VideosVisitor() {
  return (
    <div className="mdp-stack">
      <section className="ui-card soc-videos-intro" aria-labelledby="vid-h">
        <EmptyArt name="video" />
        <div>
          <h1 id="vid-h">Short videos from creators you follow</h1>
          <p>Join free and follow a few creators. The videos they post then play here.</p>
          <div className="soc-actions">
            <GateButton action="other" title="Sign up to watch videos" className="ui-btn ui-btn--primary">
              Join free
            </GateButton>
            <Button variant="secondary" href="/login?next=%2Fvideos">
              Log in
            </Button>
          </div>
        </div>
      </section>
      <SuggestedCreators />
      <SuggestedCommunities />
      <SuggestedEvents />
    </div>
  );
}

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
  const head = (
    <Card pad className="pg-head">
      <div className="pg-head__row">
        <span className="pg-head__icon" aria-hidden="true">
          <Clapperboard size={22} />
        </span>
        <div>
          <h1>Videos</h1>
          <p>Short videos from creators you follow or subscribe to.</p>
        </div>
      </div>
      <HeadArt name="party" priority />
    </Card>
  );
  if (!items.length)
    return (
      <div className="mdp-fill">
        {head}
        {loading ? (
          <Card pad className="mdp-grow" aria-busy="true">
            <ListSkeleton rows={4} />
          </Card>
        ) : error ? (
          <Card className="mdp-grow">
            <ErrorState title="We couldn't load videos" onRetry={() => { setError(""); void load(null); }}>
              {error}
            </ErrorState>
          </Card>
        ) : (
          <>
            <Card>
              <EmptyState art="video" title="No videos yet" action={{ label: "Find creators", href: "/explore" }}>
                Videos show up here when creators you follow or subscribe to post one.
              </EmptyState>
            </Card>
            <SuggestedCreators />
          </>
        )}
      </div>
    );
  return (
    <>
    <h1 className="sr-only">Videos</h1>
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
    </>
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
          {muted ? <VolumeX size={22} aria-hidden /> : <Volume2 size={22} aria-hidden />}
        </button>
        <button type="button" onClick={like} aria-pressed={liked} disabled={act.busy} aria-label={`Like, ${likes}`}>
          <Heart size={22} fill={liked ? "currentColor" : "none"} aria-hidden />
          <small>{likes}</small>
        </button>
        <button type="button" onClick={() => setShowComments((s) => !s)} aria-expanded={showComments} aria-label={`Comments, ${item.commentCount}`}>
          <MessageCircle size={22} aria-hidden />
          <small>{item.commentCount}</small>
        </button>
        <button type="button" onClick={share} disabled={act.busy || shared} aria-label={shared ? "Shared" : "Share to your profile"}>
          {shared ? <Check size={22} aria-hidden /> : <Share2 size={22} aria-hidden />}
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
  events: { id: string; slug: string; title: string; startsAt: string; timezone: string; venueName: string; imageUrl: string; category: string; city: { name: string } | null }[];
  venues: { id: string; slug: string; name: string; category: string; imageUrl: string; city: { name: string } }[];
  communities: { id: string; slug: string; name: string; category: string; memberCount: number }[];
  outings: { id: string; title: string; startsAt: string; status: string; kind: string; city: { name: string; timezone: string } }[];
  bookmarks: number;
};
const SAVED_TABS = [
  ["all", "All", Bookmark],
  ["EVENT", "Events", CalendarDays],
  ["VENUE", "Places", Store],
  ["COMMUNITY", "Communities", UsersRound],
  ["OUTING", "Outings", Handshake],
] as const;
const SAVED_KIND: Record<string, string> = { EVENT: "Event", VENUE: "Place", COMMUNITY: "Community", OUTING: "Outing" };
function Saved() {
  const { data, error, loading, reload } = useApi<SavedData>("saved");
  const act = useAction();
  const toast = useToast();
  const [tab, setTab] = useState<(typeof SAVED_TABS)[number][0]>("all");
  const [removed, setRemoved] = useState<string[]>([]);
  async function unsave(targetType: string, targetId: string, title: string) {
    if (await act.run("saved/toggle", { targetType, targetId })) {
      setRemoved((r) => [...r, targetType + targetId]);
      toast(`Removed “${title}” from saved.`, "success");
    } else toast("Could not remove it. Please try again.", "error");
  }
  const all: { type: string; id: string; href: string; title: string; sub: string; cover: string }[] = !data
    ? []
    : [
        ...data.events.map((e) => ({ type: "EVENT", id: e.id, href: `/events/${e.slug}`, title: e.title, sub: `${when(e.startsAt, e.timezone)} · ${[e.venueName, e.city?.name].filter(Boolean).join(", ")}`, cover: eventCover(e).src })),
        ...data.venues.map((v) => ({ type: "VENUE", id: v.id, href: `/venues/${v.slug}`, title: v.name, sub: [label(v.category), v.city?.name].filter(Boolean).join(" · "), cover: venueCover(v).src })),
        ...data.communities.map((c) => ({ type: "COMMUNITY", id: c.id, href: `/communities/${c.slug}`, title: c.name, sub: `${label(c.category)} · ${memberText(c.memberCount)}`, cover: communityCover(c).src })),
        ...data.outings.map((o) => ({ type: "OUTING", id: o.id, href: `/outings/${o.id}`, title: o.title, sub: `${when(o.startsAt, o.city.timezone)} · ${o.city.name} · ${o.status.toLowerCase()}`, cover: outingCover(o).src })),
      ].filter((r) => !removed.includes(r.type + r.id));
  const rows = all.filter((r) => tab === "all" || r.type === tab);
  return (
    <div className="mdp-fill">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <Bookmark size={22} />
          </span>
          <div>
            <h1>Saved</h1>
            <p>{data ? `${all.length} saved item${all.length === 1 ? "" : "s"}. Only you can see these.` : "Events, places, communities and outings you saved."}</p>
          </div>
          {data && (
            <Button className="pg-head__end" href="/bookmarks" icon={<FileText size={18} />}>
              Saved posts ({data.bookmarks})
            </Button>
          )}
        </div>
        {data && (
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
        )}
        <HeadArt name="plans" priority />
      </Card>
      {loading && !data ? (
        <Card pad className="mdp-grow" aria-busy="true">
          <ListSkeleton rows={6} />
        </Card>
      ) : error || !data ? (
        <Card className="mdp-grow">
          <ErrorState title="We couldn't load your saved items" onRetry={reload}>
            {error || "Please try again."}
          </ErrorState>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState art="saved" title={tab === "all" ? "Nothing saved yet" : "Nothing saved here yet"} action={{ label: "Browse events", href: "/events" }}>
            Tap Save on events, places, communities and outings to collect them here.
          </EmptyState>
        </Card>
      ) : (
        <Card className={rows.length > 5 ? "mdp-grow" : ""}>
          <ul className="pg-saved__list">
            {rows.map((r) => (
              <li key={r.type + r.id}>
                <Link href={r.href} tabIndex={-1} aria-hidden="true" className="pg-saved__img">
                  <RemoteImg src={r.cover} width={240} height={160} sizes="120px" />
                </Link>
                <div className="pg-saved__text">
                  <Link href={r.href}>{r.title}</Link>
                  <small>{r.sub}</small>
                  <span className="pg-saved__kind">{SAVED_KIND[r.type]}</span>
                </div>
                <Button size="sm" disabled={act.busy} onClick={() => unsave(r.type, r.id, r.title)} aria-label={`Remove ${r.title} from saved`}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data && rows.length <= 5 && <SuggestedEvents className="mdp-grow" limit={rows.length > 2 ? 3 : 6} />}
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
    <div className="mdp-fill">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <MessagesSquare size={22} />
          </span>
          <div>
            <h1>Group chats</h1>
            <p>Chats for your outings, events and communities.</p>
          </div>
          <Button className="pg-head__end" href="/messages" icon={<MessageCircle size={18} />}>
            Direct messages
          </Button>
        </div>
        {!!data?.items.length && (
          <PillRow label="Filter chats">
            <Chip active={filter === "all"} onClick={() => setFilter("all")}>
              All ({data.items.length})
            </Chip>
            <Chip active={filter === "unread"} onClick={() => setFilter("unread")}>
              Unread ({unreadCount})
            </Chip>
          </PillRow>
        )}
        <HeadArt name="people" priority />
      </Card>
      {loading && !data ? (
        <Card pad className="mdp-grow" aria-busy="true">
          <ListSkeleton rows={6} />
        </Card>
      ) : error ? (
        <Card className="mdp-grow">
          <ErrorState title="We couldn't load your chats" onRetry={reload}>
            {error}
          </ErrorState>
        </Card>
      ) : !data?.items.length ? (
        <Card>
          <EmptyState art="chat" title="No group chats yet" action={{ label: "Find an outing", href: "/go-together" }}>
            A chat opens when you join an outing or a community, or when you say you are going to an event.
          </EmptyState>
        </Card>
      ) : shown.length === 0 ? (
        <Card className="mdp-grow">
          <EmptyState art="bell" title="You're all caught up">
            No unread group chats.
          </EmptyState>
        </Card>
      ) : (
        <Card className={shown.length > 5 ? "mdp-grow" : ""}>
          <ul className="soc-chats">
            {shown.map((c) => (
              <li key={c.id}>
                <Link className={"soc-chat-item" + (c.unread > 0 ? " is-unread" : "")} href={`/chats/${c.id}`}>
                  <span className="soc-chat-icon" aria-hidden="true">
                    {c.kind === "OUTING" ? <Handshake size={24} /> : c.kind === "EVENT" ? <Ticket size={24} /> : <UsersRound size={24} />}
                  </span>
                  <span className="soc-chat-text">
                    <strong>{c.title || "Group chat"}</strong>
                    <span>
                      {c.last ? `${c.last.sender.name}: ${c.last.body}` : `${label(c.kind)} chat · ${c.members} member${c.members === 1 ? "" : "s"}`}
                    </span>
                  </span>
                  {c.last && <time dateTime={c.last.at}>{ago(c.last.at)}</time>}
                  {c.unread > 0 && <span className="soc-unread" aria-label={`${c.unread} unread`}>{c.unread}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data && data.items.length <= 5 && <SuggestedCommunities className="mdp-grow" limit={data.items.length > 2 ? 3 : 6} />}
    </div>
  );
}
