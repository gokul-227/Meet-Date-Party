"use client";
/* Message attachments are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Handshake, Heart, ImagePlus, Loader2, MessageCircle, RotateCw, Search, SendHorizontal, Ticket, UsersRound, X } from "lucide-react";
import { api as request } from "@/lib/client";
import type { Account, Act, ActionResult, Conversation, Message, Page } from "@/lib/types";
import { Avatar, Button, EmptyState, ErrorState, IconButton, ListSkeleton, Skeleton } from "../ui";
import { upload } from "../workspace-forms";
import { ReportButton } from "../safety/report-or-block";
import { timeAgo } from "./time";
import "./messages.css";
import "./inbox.css";

const api = <T = ActionResult,>(path: string, data?: unknown) => request<T>(path, data);

/** A text message typed here that the server has not confirmed yet (optimistic send, text only). */
type Outgoing = { key: string; body: string; at: string; state: "sending" | "failed"; error?: string; unsure?: boolean };

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** "Today", "Yesterday", "Mon 30 Nov" or "30 Nov 2025" for the day separators. */
function dayLabel(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const sameDay = (a: string, b: string) => startOfDay(new Date(a)) === startOfDay(new Date(b));

/**
 * Merges a freshly fetched newest page into what is on screen: keeps older pages the user loaded with
 * "Earlier messages" (polling and sending used to drop them), replaces everything the new page covers.
 */
function mergeNewest(current: Message[], fresh: Message[]) {
  if (!fresh.length) return current.length ? current : fresh;
  const oldest = new Date(fresh[0].createdAt).getTime();
  const ids = new Set(fresh.map((m) => m.id));
  const older = current.filter((m) => !ids.has(m.id) && new Date(m.createdAt).getTime() < oldest);
  return [...older, ...fresh];
}

type GroupChat = { id: string; kind: string; title: string; members: number; last: { body: string; at: string; sender: { name: string } } | null; unread: number; updatedAt: string };
type DatingChat = { conversation_id: string; created_at: string; unread: number; state: string; profile: { name: string; photos?: { url: string }[] } };
export type InboxKind = "direct" | "group" | "dating";
/** One row of the inbox: a direct conversation (opens here) or a group or dating chat (opens in its own place). */
export type InboxRow = { key: string; kind: InboxKind; title: string; sub: string; at: string; unread: number; href?: string; direct?: Conversation; photo?: string; groupKind?: string };

/**
 * Group chats and dating chats for the inbox. Dating is asked for only when the account has a dating profile,
 * so a member without one never gets an error. Failures leave that part out; the rest of the inbox still works.
 */
function useOtherChats() {
  const [groups, setGroups] = useState<GroupChat[]>([]),
    [dating, setDating] = useState<DatingChat[]>([]),
    [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    request<{ items: GroupChat[] }>("chats")
      .then((r) => live && setGroups(r.items))
      .catch(() => {});
    fetch("/api/dating/v1/unified/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => (u && !u.enrollmentRequired && !u.pendingDeletion && !u.ageLocked ? fetch("/api/dating/v1/matches?limit=50") : null))
      .then((r) => (r && r.ok ? r.json() : null))
      .then((d) => live && d && setDating(d.items || []))
      .catch(() => {});
    const t = setInterval(() => document.visibilityState === "visible" && setTick((x) => x + 1), 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [tick]);
  return { groups, dating };
}

/** Direct, group and dating conversations in one list, newest first. */
export function inboxRows(direct: Conversation[], groups: GroupChat[], dating: DatingChat[]): InboxRow[] {
  return [
    ...direct.map((c) => ({ key: "d" + c.id, kind: "direct" as const, title: c.other?.name ?? "", sub: c.lastMessage || "No messages yet. Say hello.", at: c.updatedAt, unread: c.unread, direct: c })),
    ...groups.map((g) => ({
      key: "g" + g.id,
      kind: "group" as const,
      title: g.title || "Group chat",
      sub: g.last ? `${g.last.sender.name}: ${g.last.body}` : `${g.members} member${g.members === 1 ? "" : "s"} · say hello`,
      at: g.last?.at ?? g.updatedAt,
      unread: g.unread,
      href: "/chats/" + g.id,
      groupKind: g.kind,
    })),
    ...dating.map((m) => ({
      key: "m" + m.conversation_id,
      kind: "dating" as const,
      title: m.profile.name,
      sub: m.unread ? `${m.unread} new ${m.unread === 1 ? "message" : "messages"}` : m.state === "pending" ? "New match: say hello" : m.state === "expired" ? "Match expired" : "Dating chat",
      at: m.created_at,
      unread: m.unread,
      href: "/dating/messages/" + m.conversation_id,
      // The dating service names its files /api/v1/...; the app serves them under /api/dating/v1/ (as the dating client does).
      photo: m.profile.photos?.[0]?.url?.replace(/^\/api\/v1\//, "/api/dating/v1/"),
    })),
  ].sort((a, b) => (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0) || new Date(b.at).getTime() - new Date(a.at).getTime());
}
const FILTERS: { id: "all" | InboxKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "direct", label: "Direct" },
  { id: "group", label: "Groups" },
  { id: "dating", label: "Dating" },
];
const EMPTY: Record<"all" | InboxKind, { title: string; text: string; href: string; label: string }> = {
  all: { title: "No conversations yet", text: "Message someone from Networking, join a community or an outing, or match in dating, and your chats show up here.", href: "/people", label: "Meet people" },
  direct: { title: "No direct messages yet", text: "Tap Message on someone in Networking, in your groups or on a creator's page.", href: "/networking", label: "Find people" },
  group: { title: "No group chats yet", text: "Join a community or an outing, or say you're going to an event, and its chat shows up here.", href: "/communities", label: "Find a community" },
  dating: { title: "No dating chats yet", text: "When you and someone like each other in dating, your chat shows up here.", href: "/dating/discover", label: "Open dating" },
};

/** /messages and /creator/messages: inbox list on the left, open thread on the right (one pane at a time on phones). */
export function MessagesPage({
  rows,
  me,
  act,
  loading,
}: {
  rows: Conversation[];
  me: Account | null;
  act: Act;
  loading: boolean;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const id = params.get("conversation") ?? "";
  const active = rows.find((c) => c.id === id);
  const [messages, setMessages] = useState<Message[]>([]),
    [threadState, setThreadState] = useState<"loading" | "ready" | "error">("loading"),
    [loadError, setLoadError] = useState(""),
    [body, setBody] = useState(""),
    [attachment, setAttachment] = useState<{ id: string; name: string; preview: string; video: boolean } | undefined>(),
    [uploading, setUploading] = useState(false),
    [outgoing, setOutgoing] = useState<Outgoing[]>([]),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [olderBusy, setOlderBusy] = useState(false),
    [cursor, setCursor] = useState<string | null>(null),
    [threadId, setThreadId] = useState(""),
    [filter, setFilter] = useState<"all" | InboxKind>("all"),
    [tick, setTick] = useState(0);
  const other = useOtherChats();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keepScroll = useRef(false);
  // Reset the thread while rendering when the selected conversation changes (no effect needed).
  if (threadId !== id) {
    setThreadId(id);
    setMessages([]);
    setOutgoing([]);
    setCursor(null);
    setError("");
    setLoadError("");
    setThreadState("loading");
    setBody("");
    setAttachment(undefined);
  }
  const refresh = useCallback(async () => {
    const v = await api<Page<Message>>("conversations/" + id);
    setMessages((m) => mergeNewest(m, v.items));
    setCursor((c) => c ?? v.nextCursor);
    return v.items;
  }, [id]);
  useEffect(() => {
    if (!id) return;
    let live = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = (first: boolean) =>
      api<Page<Message>>("conversations/" + id)
        .then((v) => {
          if (!live) return;
          setMessages((m) => (first ? v.items : mergeNewest(m, v.items)));
          if (first) setCursor(v.nextCursor);
          setThreadState("ready");
          setLoadError("");
          api("conversations/" + id + "/read", {}).catch(() => {});
        })
        // A failed first load shows an error with Retry; a failed poll keeps the thread on screen.
        .catch((e: Error) => live && first && (setLoadError(e.message), setThreadState("error")));
    void update(true);
    // Poll only while the tab is visible (CODE-019), refresh once on return.
    const start = () => {
      if (timer === undefined) timer = setInterval(() => void update(false), 5000);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        void update(false);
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
  }, [id, tick]);
  const lastKey = (outgoing.at(-1)?.key ?? "") + (messages.at(-1)?.id ?? "");
  useEffect(() => {
    if (keepScroll.current) {
      keepScroll.current = false;
      return;
    }
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastKey]);
  // Free local preview URLs.
  useEffect(() => () => attachment && URL.revokeObjectURL(attachment.preview), [attachment]);

  const open = (c: Conversation) => {
    router.replace(pathname + "?conversation=" + encodeURIComponent(c.id));
    if (c.unread) act("conversations/" + c.id + "/read", {}, { quiet: true });
  };

  /** Sends a text-only message optimistically: it shows at once as "Sending…" and turns into the real message. */
  async function sendText(text: string, key = crypto.randomUUID()) {
    const at = new Date().toISOString();
    setOutgoing((o) => [...o.filter((x) => x.key !== key), { key, body: text, at, state: "sending" }]);
    try {
      await api("conversations/" + id + "/messages", { body: text });
      await refresh().catch(() => {});
      setOutgoing((o) => o.filter((x) => x.key !== key));
    } catch (err) {
      const e = err as Error & { status?: number };
      // No HTTP status means the request may or may not have reached the server: say so, and check before a retry.
      setOutgoing((o) =>
        o.map((x) => (x.key === key ? { ...x, state: "failed", error: e.status ? e.message : "No connection.", unsure: !e.status } : x)),
      );
    }
  }
  async function retry(o: Outgoing) {
    if (o.unsure) {
      // The first try may have arrived: look for it before sending again (no duplicates).
      const fresh = await refresh().catch(() => null);
      const arrived = fresh?.some((m) => m.sender.id === me?.id && m.body === o.body && new Date(m.createdAt).getTime() >= new Date(o.at).getTime() - 5000);
      if (arrived) {
        setOutgoing((x) => x.filter((y) => y.key !== o.key));
        return;
      }
    }
    void sendText(o.body, o.key);
  }

  async function submit() {
    const text = body.trim();
    if (pending || uploading || (!text && !attachment)) return;
    setError("");
    if (!attachment) {
      setBody("");
      void sendText(text);
      inputRef.current?.focus();
      return;
    }
    // Media is not optimistic: wait for the server so a failed upload never looks sent.
    setPending(true);
    try {
      await api("conversations/" + id + "/messages", { body: text, mediaId: attachment.id });
      setBody("");
      setAttachment(undefined);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }

  const q = query.trim().toLowerCase();
  const all = inboxRows(rows, other.groups, other.dating);
  const unreadOf = (k: "all" | InboxKind) => all.filter((r) => r.unread > 0 && (k === "all" || r.kind === k)).length;
  const list = all.filter(
    (r) => (filter === "all" || r.kind === filter) && (!q || r.title.toLowerCase().includes(q) || Boolean(r.direct?.other?.username.toLowerCase().includes(q))),
  );
  const unreadTotal = unreadOf("all");

  // Thread items with day separators and a time under the last bubble of each run.
  const items: Array<{ kind: "day"; label: string; key: string } | { kind: "msg"; m: Message; mine: boolean; tail: boolean; first: boolean }> = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    if (!prev || !sameDay(prev.createdAt, m.createdAt)) items.push({ kind: "day", label: dayLabel(m.createdAt), key: "d" + m.id });
    const gap = (a?: Message, b?: Message) =>
      !a || !b || a.sender.id !== b.sender.id || Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) > 10 * 60_000;
    items.push({ kind: "msg", m, mine: m.sender.id === me?.id, tail: gap(m, next), first: gap(prev, m) });
  });

  return (
    <div className={"ui-card msg-inbox" + (id ? " has-thread" : "") + (!id && !loading && rows.length === 0 ? " is-empty" : "")}>
      <aside className="msg-list" aria-labelledby="msg-list-title">
        <div className="msg-list__head">
          <div className="msg-list__title"><span className="msg-list__glyph" aria-hidden="true"><MessageCircle size={19} /></span><div><h1 id="msg-list-title">Messages</h1><small>{unreadTotal > 0 ? `${unreadTotal} unread` : "Your conversations"}</small></div></div>
        </div>
        <div className="msg-filters" role="group" aria-label="Show">
          {FILTERS.map((f) => {
            const n = unreadOf(f.id);
            return (
              <button key={f.id} type="button" className={"msg-filter" + (filter === f.id ? " is-on" : "")} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                {n > 0 && (
                  <span className="msg-filter__n">
                    {n}
                    <span className="msg-sr"> unread</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <label className="msg-search">
          <Search size={16} aria-hidden="true" />
          <span className="msg-sr">Search conversations</span>
          <input type="search" name="conversation-search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {loading && !rows.length ? (
          <div className="msg-pad">
            <ListSkeleton rows={5} tone="pink" label="Loading your messages" />
          </div>
        ) : list.length === 0 && !q ? (
          <EmptyState art="chat" title={EMPTY[filter].title} action={{ label: EMPTY[filter].label, href: EMPTY[filter].href }}>
            {EMPTY[filter].text}
          </EmptyState>
        ) : list.length === 0 ? (
          <p className="msg-muted msg-pad" role="status">
            No chats match “{query.trim()}”.
          </p>
        ) : (
          <ul>
            {list.map((r) => {
              const inner = (
                <>
                  {r.kind === "direct" ? (
                    <Avatar user={r.direct!.other} size={48} />
                  ) : r.kind === "dating" ? (
                    <Avatar user={{ name: r.title, avatarUrl: r.photo }} size={48} />
                  ) : (
                    <span className="msg-convo__group" aria-hidden="true">
                      {r.groupKind === "OUTING" ? <Handshake size={22} /> : r.groupKind === "EVENT" ? <Ticket size={22} /> : <UsersRound size={22} />}
                    </span>
                  )}
                  <span className="msg-convo__text">
                    <span className="msg-convo__top">
                      <b>{r.title}</b>
                      <time dateTime={r.at}>{timeAgo(r.at)}</time>
                    </span>
                    <span className="msg-convo__last">
                      {r.kind !== "direct" && (
                        <span className={"msg-kind msg-kind--" + r.kind}>
                          {r.kind === "dating" ? <Heart size={11} aria-hidden="true" /> : <UsersRound size={11} aria-hidden="true" />}
                          {r.kind === "dating" ? "Dating" : "Group"}
                        </span>
                      )}
                      {r.sub}
                    </span>
                  </span>
                  {r.unread > 0 && (
                    <span className="msg-convo__badge">
                      {r.unread > 9 ? "9+" : r.unread}
                      <span className="msg-sr"> unread</span>
                    </span>
                  )}
                </>
              );
              const cls = "msg-convo" + (r.direct && r.direct.id === id ? " is-active" : "") + (r.unread ? " is-unread" : "");
              return (
                <li key={r.key}>
                  {r.direct ? (
                    <button type="button" className={cls} aria-current={r.direct.id === id ? "true" : undefined} onClick={() => open(r.direct!)}>
                      {inner}
                    </button>
                  ) : (
                    <Link className={cls} href={r.href!}>
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </aside>
      <section className="msg-thread" aria-label={active ? "Conversation with " + active.other.name : "Conversation"}>
        {!id ? (
          <EmptyState art="chat" title="Your messages">
            Pick a chat to read it, or tap Message on someone in Networking or your groups.
          </EmptyState>
        ) : (
          <>
            <header className="msg-thread__head">
              <IconButton label="Back to chats" className="msg-thread__back" onClick={() => router.replace(pathname)}>
                <ArrowLeft size={20} />
              </IconButton>
              {active ? (
                active.other.creator ? (
                  <Link href={"/" + active.other.username} className="msg-thread__who">
                    <Avatar user={active.other} size={40} />
                    <span>
                      <b>{active.other.name}</b>
                      <small>@{active.other.username}</small>
                    </span>
                  </Link>
                ) : (
                  // Only creators have a public page; a link here would end in a 404.
                  <span className="msg-thread__who">
                    <Avatar user={active.other} size={40} />
                    <span>
                      <b>{active.other.name}</b>
                      <small>@{active.other.username}</small>
                    </span>
                  </span>
                )
              ) : (
                <span className="msg-thread__who">
                  <Skeleton width={40} height={40} circle />
                  <Skeleton width={120} height={14} />
                </span>
              )}
              {active && (
                <ReportButton
                  targetType="USER"
                  targetId={active.other.id}
                  person={active.other}
                  label="Report"
                  className="mdp-btn msg-thread__report"
                  onBlocked={() => router.replace(pathname)}
                />
              )}
            </header>
            <div className="msg-thread__body" role="log" aria-live="polite" aria-relevant="additions" aria-label="Messages">
              {threadState === "loading" ? (
                <div role="status" className="msg-thread__loading" aria-busy="true" aria-label="Loading messages">
                  <Skeleton width="45%" height={36} />
                  <Skeleton width="60%" height={36} style={{ alignSelf: "flex-end" }} />
                  <Skeleton width="35%" height={36} />
                </div>
              ) : threadState === "error" ? (
                <ErrorState title="Couldn't load this conversation" onRetry={() => setTick((t) => t + 1)} headingLevel={2}>
                  {loadError || "Check your connection and try again."}
                </ErrorState>
              ) : (
                <>
                  {cursor && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="msg-thread__older"
                      loading={olderBusy}
                      onClick={async () => {
                        setOlderBusy(true);
                        try {
                          const older = await api<Page<Message>>("conversations/" + id + "?cursor=" + cursor);
                          keepScroll.current = true;
                          setMessages((m) => [...older.items.filter((o) => !m.some((x) => x.id === o.id)), ...m]);
                          setCursor(older.nextCursor);
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setOlderBusy(false);
                        }
                      }}
                    >
                      Earlier messages
                    </Button>
                  )}
                  {messages.length === 0 && outgoing.length === 0 && (
                    <div className="msg-thread__hello">
                      {active && <Avatar user={active.other} size={72} />}
                      <p>
                        <b>{active ? "Start chatting with " + active.other.name : "No messages yet"}</b>
                        <span>Say hello. Messages you send show up here.</span>
                      </p>
                    </div>
                  )}
                  {items.map((it) =>
                    it.kind === "day" ? (
                      <p className="msg-day" key={it.key}>
                        <span>{it.label}</span>
                      </p>
                    ) : (
                      <div
                        className={"msg" + (it.mine ? " is-mine" : "") + (it.first ? " is-first" : "") + (it.tail ? " is-tail" : "")}
                        key={it.m.id}
                      >
                        {!it.mine && (it.tail ? <Avatar user={it.m.sender} size={28} /> : <span className="msg__spacer" aria-hidden="true" />)}
                        <div className="msg__col">
                          <span className="msg-sr">{it.mine ? "You" : it.m.sender.name}: </span>
                          <div className="msg__bubble" title={new Date(it.m.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })}>
                            {it.m.deletedAt ? (
                              <p>
                                <em>Message deleted</em>
                              </p>
                            ) : (
                              it.m.body && <p>{it.m.body}</p>
                            )}
                            {it.m.media &&
                              (it.m.media.mime.startsWith("video") ? (
                                <video controls src={"/api/media/" + it.m.media.id} />
                              ) : (
                                <img alt="Photo attachment" src={"/api/media/" + it.m.media.id} />
                              ))}
                          </div>
                          {it.tail && (
                            <time className="msg__time" dateTime={it.m.createdAt}>
                              {clock(it.m.createdAt)}
                            </time>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                  {outgoing.map((o) => (
                    <div className={"msg is-mine is-tail is-pending" + (o.state === "failed" ? " is-failed" : "")} key={o.key}>
                      <div className="msg__col">
                        <div className="msg__bubble">
                          <p>{o.body}</p>
                        </div>
                        {o.state === "sending" ? (
                          <span className="msg__time">
                            <Loader2 size={12} className="msg__spin" aria-hidden="true" /> Sending…
                          </span>
                        ) : (
                          <span className="msg__failed" role="alert">
                            <AlertCircle size={14} aria-hidden="true" />
                            {o.unsure ? "Not confirmed. " : "Not sent. "}
                            {o.error}
                            <button type="button" onClick={() => void retry(o)}>
                              <RotateCw size={12} aria-hidden="true" /> Retry
                            </button>
                            <button type="button" onClick={() => setOutgoing((x) => x.filter((y) => y.key !== o.key))}>
                              Discard
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </>
              )}
              <div ref={endRef} />
            </div>
            {error && (
              <p role="alert" className="msg-thread__error">
                <AlertCircle size={16} aria-hidden="true" /> {error}
                <button type="button" aria-label="Dismiss" onClick={() => setError("")}>
                  <X size={14} />
                </button>
              </p>
            )}
            {attachment && (
              <div className="msg-attach-preview">
                {attachment.video ? <span className="msg-attach-preview__video">Video</span> : <img src={attachment.preview} alt="" />}
                <span>{attachment.name}</span>
                <IconButton label="Remove attachment" onClick={() => setAttachment(undefined)}>
                  <X size={16} />
                </IconButton>
              </div>
            )}
            <form
              className="msg-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <label className={"ui-btn ui-btn--icon msg-attach" + (uploading ? " is-loading" : "")} title="Attach a photo or video">
                {uploading ? <Loader2 size={20} className="msg__spin" aria-hidden="true" /> : <ImagePlus size={20} aria-hidden="true" />}
                <span className="msg-sr">{uploading ? "Uploading attachment" : "Attach a photo or video"}</span>
                <input
                  type="file"
                  name="attachment"
                  disabled={uploading || threadState !== "ready"}
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setUploading(true);
                    setError("");
                    try {
                      const mediaId = await upload(file, "message");
                      setAttachment({ id: mediaId, name: file.name, preview: URL.createObjectURL(file), video: file.type.startsWith("video") });
                    } catch (err) {
                      setError((err as Error).message || "Upload failed. Try another file.");
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
              <label className="msg-sr" htmlFor="msg-input">
                Message
              </label>
              <textarea
                id="msg-input"
                ref={inputRef}
                name="message"
                className="msg-composer__input"
                rows={1}
                placeholder={active ? "Message " + active.other.name.split(" ")[0] : "Write a message"}
                value={body}
                disabled={threadState !== "ready"}
                onChange={(e) => {
                  setBody(e.target.value);
                  const t = e.target;
                  t.style.height = "auto";
                  t.style.height = Math.min(t.scrollHeight, 140) + "px";
                }}
                onKeyDown={(e) => {
                  // Enter sends on devices with a keyboard; Shift+Enter adds a line. Phones keep Enter for new lines.
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) {
                    e.preventDefault();
                    void submit();
                    (e.target as HTMLTextAreaElement).style.height = "auto";
                  }
                }}
                maxLength={4000}
              />
              <IconButton
                type="submit"
                label={pending ? "Sending" : "Send message"}
                className="msg-composer__send"
                disabled={pending || uploading || threadState !== "ready" || (!body.trim() && !attachment)}
              >
                {pending ? <Loader2 size={20} className="msg__spin" /> : <SendHorizontal size={20} />}
              </IconButton>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
