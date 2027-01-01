"use client";
/* Message attachments are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, ImagePlus, Loader2, MessageCircle, RotateCw, Search, SendHorizontal, X } from "lucide-react";
import { api as request } from "@/lib/client";
import type { Account, Act, ActionResult, Conversation, Message, Page } from "@/lib/types";
import { Avatar, Button, EmptyState, ErrorState, IconButton, ListSkeleton, Skeleton } from "../ui";
import { upload } from "../workspace-forms";
import { ReportButton } from "../safety/report-or-block";
import { timeAgo } from "./time";
import "./messages.css";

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
    [tick, setTick] = useState(0);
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
  const list = rows.filter((c) => !q || c.other?.name.toLowerCase().includes(q) || c.other?.username.toLowerCase().includes(q));
  const unreadTotal = rows.reduce((n, c) => n + (c.unread > 0 ? 1 : 0), 0);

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
    <div className={"ui-card msg-inbox" + (id ? " has-thread" : "")}>
      <aside className="msg-list" aria-labelledby="msg-list-title">
        <div className="msg-list__head">
          <div className="msg-list__title"><span className="msg-list__glyph" aria-hidden="true"><MessageCircle size={19} /></span><div><h1 id="msg-list-title">Messages</h1><small>{unreadTotal > 0 ? `${unreadTotal} unread` : "Your conversations"}</small></div></div>
          <Button size="sm" variant="secondary" className="msg-list__groups" href="/chats">
            Group chats
          </Button>
        </div>
        <label className="msg-search">
          <Search size={16} aria-hidden="true" />
          <span className="msg-sr">Search conversations</span>
          <input type="search" name="conversation-search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {loading && !rows.length ? (
          <div className="msg-pad">
            <ListSkeleton rows={5} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState art="chat" title="No conversations yet" action={{ label: "Find people", href: "/explore" }}>
            Message a creator or a friend from their profile and your chats will show up here.
          </EmptyState>
        ) : list.length === 0 ? (
          <p className="msg-muted msg-pad" role="status">
            No chats match “{query.trim()}”.
          </p>
        ) : (
          <ul>
            {list.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={"msg-convo" + (c.id === id ? " is-active" : "") + (c.unread ? " is-unread" : "")}
                  aria-current={c.id === id ? "true" : undefined}
                  onClick={() => open(c)}
                >
                  <Avatar user={c.other} size={48} />
                  <span className="msg-convo__text">
                    <span className="msg-convo__top">
                      <b>{c.other?.name}</b>
                      <time dateTime={c.updatedAt}>{timeAgo(c.updatedAt)}</time>
                    </span>
                    <span className="msg-convo__last">{c.lastMessage || "No messages yet. Say hello."}</span>
                  </span>
                  {c.unread > 0 && (
                    <span className="msg-convo__badge">
                      {c.unread > 9 ? "9+" : c.unread}
                      <span className="msg-sr"> unread</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      <section className="msg-thread" aria-label={active ? "Conversation with " + active.other.name : "Conversation"}>
        {!id ? (
          <EmptyState art="chat" title="Your messages">
            Pick a chat to read it, or message someone from their profile.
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
