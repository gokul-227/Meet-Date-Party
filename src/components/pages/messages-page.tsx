"use client";
/* Message attachments are authenticated no-store media; skip next/image caching. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ImagePlus, MessageCircle, Search, SendHorizontal, X } from "lucide-react";
import { api as request } from "@/lib/client";
import type { Account, Act, ActionResult, Conversation, Message, Page } from "@/lib/types";
import { Avatar, Button, EmptyState, IconButton, ListSkeleton } from "../ui";
import { upload } from "../workspace-forms";
import { timeAgo } from "./time";
import "./pages.css";

const api = <T = ActionResult,>(path: string, data?: unknown) => request<T>(path, data);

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
    [body, setBody] = useState(""),
    [attachment, setAttachment] = useState<string | undefined>(),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [cursor, setCursor] = useState<string | null>(null),
    [threadId, setThreadId] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  // Reset the thread while rendering when the selected conversation changes (no effect needed).
  if (threadId !== id) {
    setThreadId(id);
    setMessages([]);
    setCursor(null);
    setError("");
  }
  useEffect(() => {
    if (!id) return;
    let live = true;
    const update = () =>
      api<Page<Message>>("conversations/" + id)
        .then((v) => {
          if (!live) return;
          setMessages(v.items);
          setCursor(v.nextCursor);
          api("conversations/" + id + "/read", {}).catch(() => {});
        })
        .catch((e: Error) => live && setError(e.message));
    update();
    const t = setInterval(update, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id]);
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastId]);
  const open = (c: Conversation) => {
    router.replace(pathname + "?conversation=" + encodeURIComponent(c.id));
    if (c.unread) act("conversations/" + c.id + "/read", {});
  };
  const list = rows.filter((c) => c.other?.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className={"ui-card pg-inbox" + (id ? " has-thread" : "")}>
      <aside className="pg-inbox__list" aria-label="Conversations">
        <div className="pg-inbox__head">
          <h1>Chats</h1>
        </div>
        <label className="pg-search pg-search--sm">
          <Search size={16} aria-hidden="true" />
          <span className="pg-sr">Search conversations</span>
          <input type="search" placeholder="Search Messenger" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {loading && !rows.length ? (
          <div className="pg-pad">
            <ListSkeleton rows={5} />
          </div>
        ) : list.length === 0 ? (
          <p className="pg-muted pg-pad">{rows.length ? "No chats match." : "No conversations yet."}</p>
        ) : (
          <ul>
            {list.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={"pg-convo" + (c.id === id ? " is-active" : "") + (c.unread ? " is-unread" : "")}
                  aria-current={c.id === id ? "true" : undefined}
                  onClick={() => open(c)}
                >
                  <Avatar user={c.other} size={48} />
                  <span className="pg-convo__text">
                    <b>{c.other?.name}</b>
                    <small>
                      <span>{c.lastMessage || "Say hello"}</span>
                      <span aria-hidden="true"> · </span>
                      {timeAgo(c.updatedAt)}
                    </small>
                  </span>
                  {c.unread > 0 && <span className="pg-notif__dot" aria-label={c.unread + " unread"} />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      <section className="pg-thread" aria-label={active ? "Conversation with " + active.other.name : "Conversation"}>
        {!id ? (
          <EmptyState icon={<MessageCircle size={28} />} title="Your messages">
            Pick a chat on the left, or message a creator from their profile.
          </EmptyState>
        ) : (
          <>
            <header className="pg-thread__head">
              <IconButton label="Back to chats" className="pg-thread__back" onClick={() => router.replace(pathname)}>
                <ArrowLeft size={20} />
              </IconButton>
              {active && (
                <Link href={"/" + active.other.username} className="pg-thread__who">
                  <Avatar user={active.other} size={40} />
                  <span>
                    <b>{active.other.name}</b>
                    <small>@{active.other.username}</small>
                  </span>
                </Link>
              )}
            </header>
            <div className="pg-thread__body">
              {cursor && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="pg-thread__older"
                  onClick={async () => {
                    const older = await api<Page<Message>>("conversations/" + id + "?cursor=" + cursor);
                    setMessages((m) => [...older.items, ...m]);
                    setCursor(older.nextCursor);
                  }}
                >
                  Earlier messages
                </Button>
              )}
              {messages.map((m) => {
                const mine = m.sender.id === me?.id;
                return (
                  <div className={"pg-msg" + (mine ? " is-mine" : "")} key={m.id}>
                    {!mine && <Avatar user={m.sender} size={28} />}
                    <div className="pg-msg__bubble" title={new Date(m.createdAt).toLocaleString()}>
                      {m.deletedAt ? <p><em>Message deleted</em></p> : m.body && <p>{m.body}</p>}
                      {m.media &&
                        (m.media.mime.startsWith("video") ? (
                          <video controls src={"/api/media/" + m.media.id} />
                        ) : (
                          <img alt="Message attachment" src={"/api/media/" + m.media.id} />
                        ))}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
            {error && (
              <p role="alert" className="pg-thread__error">
                {error}
              </p>
            )}
            <form
              className="pg-thread__form"
              onSubmit={async (e) => {
                e.preventDefault();
                setPending(true);
                try {
                  await api("conversations/" + id + "/messages", { body, mediaId: attachment });
                  setBody("");
                  setAttachment(undefined);
                  setMessages((await api<Page<Message>>("conversations/" + id)).items);
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setPending(false);
                }
              }}
            >
              <label className="ui-btn ui-btn--icon pg-attach" title="Attach a photo or video">
                <ImagePlus size={20} aria-hidden="true" />
                <span className="pg-sr">Attach media</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={async (e) => {
                    try {
                      if (e.target.files?.[0]) setAttachment(await upload(e.target.files[0], "message"));
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                />
              </label>
              {attachment && (
                <span className="pg-attach-ready">
                  Attachment ready
                  <button type="button" aria-label="Remove attachment" onClick={() => setAttachment(undefined)}>
                    <X size={14} />
                  </button>
                </span>
              )}
              <input
                className="pg-thread__input"
                aria-label="Message"
                placeholder="Aa"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={4000}
              />
              <Button
                type="submit"
                variant="ghost"
                aria-label={pending ? "Sending" : "Send message"}
                disabled={pending || (!body.trim() && !attachment)}
                icon={<SendHorizontal size={20} />}
              />
            </form>
          </>
        )}
      </section>
    </div>
  );
}
