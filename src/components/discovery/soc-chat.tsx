"use client";
// Group chat panel (outing, event and community chats). Polls every 4s while the tab is visible.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/client";
import { ErrorBox, Skeleton, type UserCard, ago } from "./soc-ui";
import { ReportButton } from "@/components/safety/report-or-block";

type Msg = { id: string; body: string; deleted?: boolean; at: string; sender: UserCard; mine: boolean };
type Page = { conversation: { id: string; kind: string; title: string; link: string | null; members: number }; items: Msg[]; nextCursor: string | null };

export function ChatPanel({ conversationId, compact = false, asPage = false }: { conversationId: string; compact?: boolean; asPage?: boolean }) {
  // On /chats/[id] the chat title is the page heading; embedded in another page it is a section heading.
  const Title = asPage ? "h1" : "h2";
  const [msgs, setMsgs] = useState<Msg[]>([]),
    [meta, setMeta] = useState<Page["conversation"] | null>(null),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [text, setText] = useState(""),
    [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<string | null>(null);

  const scrollDown = () => requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight }));

  useEffect(() => {
    let live = true;
    api<Page>(`chats/${conversationId}/messages`)
      .then((p) => {
        if (!live) return;
        setMsgs(p.items);
        setMeta(p.conversation);
        setCursor(p.nextCursor);
        lastId.current = p.items.at(-1)?.id ?? null;
        scrollDown();
        api(`chats/${conversationId}/read`, {}).catch(() => {});
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [conversationId]);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const p = await api<Page>(`chats/${conversationId}/messages` + (lastId.current ? `?after=${lastId.current}` : ""));
      if (p.items.length) {
        setMsgs((m) => {
          const seen = new Set(m.map((x) => x.id));
          return [...m, ...p.items.filter((x) => !seen.has(x.id))];
        });
        lastId.current = p.items.at(-1)!.id;
        scrollDown();
        api(`chats/${conversationId}/read`, {}).catch(() => {});
      }
    } catch {
      /* transient polling errors are ignored; the next tick retries */
    }
  }, [conversationId]);
  useEffect(() => {
    const t = setInterval(poll, 4000);
    const onVis = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [poll]);

  async function older() {
    if (!cursor) return;
    try {
      const p = await api<Page>(`chats/${conversationId}/messages?cursor=${cursor}`);
      setMsgs((m) => [...p.items, ...m]);
      setCursor(p.nextCursor);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError("");
    try {
      await api(`chats/${conversationId}/messages`, { body });
      setText("");
      await poll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <Skeleton rows={2} />;
  if (!meta) return <ErrorBox error={error || "Chat unavailable."} />;
  return (
    <section className={"soc-chat" + (compact ? " soc-chat-compact" : "")} aria-label={`Chat: ${meta.title}`}>
      {!compact && (
        <header className="soc-chat-head">
          <div>
            <Title className="soc-chat-title">{meta.title || "Group chat"}</Title>
            <div className="mdp-muted">
              {meta.kind.toLowerCase()} chat · {meta.members} member{meta.members === 1 ? "" : "s"}
            </div>
          </div>
          {meta.link && (
            <Link className="mdp-btn" href={meta.link}>
              Details
            </Link>
          )}
        </header>
      )}
      <div className="soc-chat-list" ref={listRef} role="log" aria-live="polite">
        {cursor && (
          <button type="button" className="mdp-btn soc-older" onClick={older}>
            Load older messages
          </button>
        )}
        {msgs.length === 0 && <p className="mdp-muted soc-center">No messages yet. Say hello and agree on a meeting point.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={"soc-msg" + (m.mine ? " soc-mine" : "")}>
            {!m.mine && <Avatar user={m.sender} />}
            <div>
              {!m.mine && <div className="soc-msg-name">{m.sender.name}</div>}
              <div className="soc-bubble">{m.deleted ? <em>Message deleted</em> : m.body}</div>
              <div className="soc-msg-time">
                {ago(m.at)}
                {!m.mine && !m.deleted && (
                  <ReportButton targetType="MESSAGE" targetId={m.id} person={m.sender} label="Report" className="soc-msg-report" onBlocked={() => setMsgs((list) => list.filter((x) => x.sender.id !== m.sender.id))} />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <ErrorBox error={error} />
      <form className="soc-chat-form" onSubmit={send}>
        <label className="soc-sr" htmlFor={`chat-${conversationId}`}>
          Message
        </label>
        <input id={`chat-${conversationId}`} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" autoComplete="off" />
        <button className="mdp-btn mdp-primary" disabled={sending || !text.trim()}>
          Send
        </button>
      </form>
      <p className="soc-safety">Meet in public places and tell a friend where you are going. Use Report on a profile if anything feels wrong. <Link href="/safety">Safety tips</Link></p>
    </section>
  );
}
