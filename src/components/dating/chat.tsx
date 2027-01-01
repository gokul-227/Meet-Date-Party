"use client";
// Chats: the list of matches beside the open conversation, and the person's profile on wide screens.
import React, { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Clock, Flag, Send, ShieldCheck, UserRound, UserX } from "lucide-react";
import { Button, Dropdown, ListSkeleton, useConfirm, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { api, DatingApiError, post, remove } from "./api";
import { useApp, useLoad, useMatches, type Match } from "./context";
import { matchLine, remaining, useMatchPage } from "./matches";
import { Empty, Face, LinkButton, LoadError, NameLine, Note } from "./parts";
import { PhotoCard, ProfileDetails, ProfileDialog } from "./profile-view";
import { ReportDialog, useBlock } from "./report";

type Message = { id: string; sender_id: string; body: string; created_at: string; deleted_at: string | null; read_at: string | null; delivered_at: string | null };
const PAGE = 20;

function ChatList({ active }: { active?: string }) {
  const { data, error, loading, reload, pager } = useMatchPage();
  const H = active ? "h2" : "h1";
  return (
    <section className="dt-chatlist" aria-label="Your chats">
      <H className="dt-chatlist__title">Chats</H>
      {loading ? (
        <div className="dt-chatlist__pad">
          <ListSkeleton rows={6} />
        </div>
      ) : error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : data?.items.length ? (
        <nav aria-label="Conversations">
          {data.items.map((m) => (
            <NavLink
              key={m.id}
              to={"/messages/" + m.conversation_id}
              className={({ isActive }) => cx("dt-chatrow", isActive && "is-active", m.unread > 0 && "is-unread")}
            >
              <Face p={m.profile} size={56} />
              <span className="dt-chatrow__text">
                <strong>{m.profile.name}</strong>
                <span>{m.unread > 0 ? `${m.unread} new ${m.unread === 1 ? "message" : "messages"}` : matchLine(m)}</span>
              </span>
              {m.unread > 0 && <span className="dt-dot" aria-hidden="true" />}
            </NavLink>
          ))}
        </nav>
      ) : (
        <Empty art="chat" title="No chats yet" text="Match with someone first. Then you can write to each other here." link="/discover" />
      )}
      {pager}
    </section>
  );
}

/** Time left, the one free extension, and the "I message first" rule. */
function MatchStatus({ match, onChange }: { match: Match; onChange: () => Promise<void> }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lines: React.ReactNode[] = [];
  if (match.state === "expired") lines.push("This match expired because nobody said hello within 72 hours.");
  if (match.state === "pending" && match.expires_at) lines.push(`Say hello in the next ${remaining(match.expires_at)} to keep this match.`);
  if (match.message_first_rule && match.state !== "expired")
    lines.push(
      match.can_message
        ? "You both chose \u201cI message first\u201d. You liked first, so you write first."
        : "You both chose \u201cI message first\u201d. They liked first, so they write first.",
    );
  if (!lines.length) return null;
  return (
    <div className="dt-note dt-note--warning dt-chat__status" role="status">
      <Clock size={18} aria-hidden="true" />
      <div>
        {lines.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
        {error && <p className="dt-error">{error}</p>}
      </div>
      {match.can_extend && (
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await post("/matches/" + match.id + "/extend");
              await onChange();
              setError("");
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Add 72 hours (once)
        </Button>
      )}
    </div>
  );
}

const dayLabel = (v: string) => {
  const d = new Date(v),
    today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
const time = (v: string) => new Date(v).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function Conversation({ id }: { id: string }) {
  const nav = useNavigate();
  const ask = useConfirm(),
    toast = useToast(),
    block = useBlock();
  const { me, socket, typing } = useApp();
  const matches = useMatches();
  const { data, error, status, loading, reload } = useLoad<{ items: Message[] }>(`/conversations/${id}/messages?limit=${PAGE}`);
  // Loaded on its own, so it works however many matches the member has.
  const { data: match, reload: reloadMatch } = useLoad<Match>(`/conversations/${id}/match`);
  const [text, setText] = useState(""),
    [err, setErr] = useState(""),
    [older, setOlder] = useState<Message[]>([]),
    [atStart, setAtStart] = useState(false),
    [busy, setBusy] = useState(""),
    [dialog, setDialog] = useState<"" | "profile" | "report">("");
  const history = useRef<HTMLDivElement>(null);
  /** Same id when a failed send is tried again, so the server never stores it twice. */
  const draft = useRef({ text: "", id: "" });
  const latest = data?.items || [];
  const messageIds = latest.map((m) => m.id).join(",");
  const reloadMatches = matches.reload;
  useEffect(() => {
    if (!messageIds) return;
    history.current?.scrollTo({ top: history.current.scrollHeight });
    void post(`/conversations/${id}/read`)
      .then(reloadMatches)
      .catch(() => {});
  }, [id, messageIds, reloadMatches]);
  const all = [...older, ...latest].filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i);
  const name = match?.profile?.name;
  const leave = () => {
    void reloadMatches();
    nav("/matches");
  };
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    if (draft.current.text !== body) draft.current = { text: body, id: crypto.randomUUID() };
    setBusy("send");
    setErr("");
    try {
      await post(`/conversations/${id}/messages`, { body, clientId: draft.current.id });
      draft.current = { text: "", id: "" };
      setText("");
      await reload();
      await reloadMatch();
    } catch (e: any) {
      // First-message word filter: warn, and let the member edit or send it for a safety check.
      if (e instanceof DatingApiError && e.status === 422) {
        setErr(e.message);
        if (
          await ask({
            title: "Check your first message",
            message: e.message,
            confirmLabel: "Send for a safety check",
            cancelLabel: "Edit message",
          })
        ) {
          try {
            const r = await post(`/conversations/${id}/messages`, { body, clientId: draft.current.id, sendForReview: true });
            draft.current = { text: "", id: "" };
            setText("");
            setErr("");
            toast(r?.message || "Sent for a safety check.", "success");
          } catch (e2: any) {
            setErr(e2.message);
          }
        }
      } else setErr(e.message);
    } finally {
      setBusy("");
    }
  }
  async function loadOlder() {
    setBusy("older");
    setErr("");
    const el = history.current,
      before = el ? el.scrollHeight - el.scrollTop : 0;
    try {
      const d = await api<{ items: Message[] }>(`/conversations/${id}/messages?limit=${PAGE}&offset=${all.length}`);
      setOlder([...d.items, ...older]);
      if (d.items.length < PAGE) setAtStart(true);
      requestAnimationFrame(() => el && (el.scrollTop = el.scrollHeight - before));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }
  async function unmatch() {
    if (
      !match ||
      !(await ask({
        title: `Unmatch ${name}?`,
        message: "The chat closes for both of you and you cannot undo this.",
        confirmLabel: "Unmatch",
        danger: true,
      }))
    )
      return;
    try {
      await remove("/matches/" + match.id);
      leave();
    } catch (e: any) {
      toast(e.message, "error");
    }
  }
  if (error && !data)
    return (
      <section className="dt-chat dt-chat--none">
        <h1 className="sr-only">Chat</h1>
        {status === 404 || status === 400 ? (
          <Empty art="chat" title="This chat is not available" text="The match has ended or the link is wrong." link="/matches" linkLabel="See your matches" />
        ) : (
          <LoadError error={error} onRetry={reload} />
        )}
      </section>
    );
  const closed = match && !match.can_message;
  return (
    <>
      <section className="dt-chat" aria-label={name ? `Chat with ${name}` : "Chat"}>
        <header className="dt-chat__head">
          <Link to="/messages" className="dt-round dt-chat__back" aria-label="Back to chats">
            <ArrowLeft size={20} />
          </Link>
          <button type="button" className="dt-chat__who" onClick={() => setDialog("profile")} disabled={!match} aria-label={name ? `See ${name}'s profile` : "Profile"}>
            <Face p={match?.profile} size={40} />
            <h1>{match ? <NameLine p={match.profile} /> : "Chat"}</h1>
          </button>
          {match && (
            <Dropdown
              trigger={(a) => (
                <button type="button" className="dt-round" aria-label="Safety and match options" title="Safety and match options" {...a}>
                  <ShieldCheck size={20} aria-hidden="true" />
                </button>
              )}
              items={[
                { label: "See profile", icon: <UserRound size={18} />, onSelect: () => setDialog("profile") },
                { label: `Report ${name}`, icon: <Flag size={18} />, onSelect: () => setDialog("report") },
                { label: `Block ${name}`, icon: <UserX size={18} />, danger: true, onSelect: () => void block({ id: match.peer_id, name: match.profile.name }).then((done) => done && leave()) },
                { label: "Unmatch", icon: <UserX size={18} />, danger: true, onSelect: () => void unmatch() },
                { label: "Safety center", icon: <ShieldCheck size={18} />, onSelect: () => nav("/safety?user=" + encodeURIComponent(match.peer_id)) },
              ]}
            />
          )}
        </header>
        {match && <MatchStatus match={match} onChange={reloadMatch} />}
        <div className="dt-chat__history" ref={history} tabIndex={0} role="log" aria-label="Messages">
          {loading ? (
            <ListSkeleton rows={4} />
          ) : (
            <>
              {latest.length === PAGE && !atStart && (
                <Button className="dt-chat__older" loading={busy === "older"} onClick={loadOlder}>
                  Earlier messages
                </Button>
              )}
              {!all.length && match && (
                <div className="dt-chat__start">
                  <Face p={match.profile} size={88} />
                  <strong>You matched with {name}</strong>
                  <span>Ask about something in their profile to get started.</span>
                </div>
              )}
              {all.map((m, i) => {
                const mine = m.sender_id === me?.id,
                  prev = all[i - 1],
                  next = all[i + 1];
                const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at);
                const last = !next || next.sender_id !== m.sender_id || +new Date(next.created_at) - +new Date(m.created_at) > 300000;
                return (
                  <React.Fragment key={m.id}>
                    {newDay && <div className="dt-chat__day">{dayLabel(m.created_at)}</div>}
                    <div className={cx("dt-msg", mine && "is-mine", last && "is-last")}>
                      <p>{m.deleted_at ? <em>Message deleted</em> : m.body}</p>
                      {last && (
                        <small>
                          {time(m.created_at)}
                          {mine && " · " + (m.read_at ? "Read" : m.delivered_at ? "Delivered" : "Sent")}
                        </small>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </>
          )}
        </div>
        {typing === id && (
          <p className="dt-chat__typing" role="status">
            {name || "They"} is typing
          </p>
        )}
        {error && data && <button type="button" onClick={reload}>Messages could not refresh. Try again</button>}
        {err && <Note tone="error" className="dt-chat__err">{err}</Note>}
        <form className="dt-composer" onSubmit={send}>
          <textarea
            aria-label="Message"
            rows={1}
            value={text}
            maxLength={2000}
            placeholder={closed ? (match.state === "expired" ? "This match has expired" : "Waiting for their first message") : "Write a message"}
            disabled={Boolean(closed)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) void send(e);
            }}
            onChange={(e) => {
              setText(e.target.value);
              if (socket.current?.readyState === 1) socket.current.send(JSON.stringify({ type: "typing", conversationId: id }));
            }}
          />
          <button type="submit" className="dt-composer__send" aria-label="Send message" disabled={!!busy || !text.trim() || Boolean(closed)}>
            <Send size={20} />
          </button>
        </form>
      </section>
      {match && (
        <aside className="dt-chatinfo" aria-label={`${name}'s profile`}>
          <PhotoCard key={match.id} p={match.profile} />
          <ProfileDetails p={match.profile} safety={leave} />
          <Button block icon={<UserX size={16} />} onClick={unmatch}>
            Unmatch
          </Button>
        </aside>
      )}
      {dialog === "profile" && match && <ProfileDialog p={match.profile} onClose={() => setDialog("")} onBlocked={leave} />}
      {dialog === "report" && match && (
        <ReportDialog person={{ id: match.peer_id, name: match.profile.name }} onClose={() => setDialog("")} onBlocked={leave} />
      )}
    </>
  );
}

export function Chats() {
  const { id } = useParams();
  return (
    <div className={cx("dt-chats", id && "is-open")}>
      <ChatList active={id} />
      {id ? (
        <Conversation key={id} id={id} />
      ) : (
        <section className="dt-chat dt-chat--none">
          <Empty
            art="chat"
            title="Choose a chat"
            text="Pick someone from the list. Keep personal details private until you trust them, and never send money."
          >
            <LinkButton to="/safety">Safety tips</LinkButton>
          </Empty>
        </section>
      )}
    </div>
  );
}
