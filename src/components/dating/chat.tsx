"use client";
// Chats: the list of matches beside the open conversation, and the person's profile on wide screens.
import React, { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate, useParams, Link } from "react-router-dom";
import HostLink from "next/link";
import { MessageText } from "./date-ideas";
import { ArrowLeft, CalendarHeart, Clock, Copy, Flag, Send, ShieldCheck, UserRound, UserX } from "lucide-react";
import { Button, Dropdown, Input, ListSkeleton, Modal, useConfirm, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { api, DatingApiError, post, remove } from "./api";
import { useApp, useLoad, useMatches, type Match } from "./context";
import { PROMPT_TEXT } from "./options";
import type { Profile } from "./api";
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
          <ListSkeleton rows={6} tone="pink" label="Loading your chats" />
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
  // Loaded on its own, so it works however many matches the member has. An ended match answers { ended: true }:
  // then the messages are not asked for at all, and live updates stop asking too.
  const { data: matchOrEnded, error: matchError, status: matchStatus, reload: reloadMatch } = useLoad<Match | Ended>(`/conversations/${id}/match`);
  const ended = matchOrEnded && "ended" in matchOrEnded ? matchOrEnded : null;
  const match = matchOrEnded && !ended ? (matchOrEnded as Match) : null;
  const msgs = useLoad<{ items: Message[] }>(match ? `/conversations/${id}/messages?limit=${PAGE}` : null, false);
  // Realtime events reload the match first; messages follow only while it is still live.
  const reloadMsgs = msgs.reload,
    haveMsgs = Boolean(msgs.data);
  useEffect(() => {
    if (match && haveMsgs) void reloadMsgs();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a fresh match answer arrives
  }, [matchOrEnded]);
  const data = msgs.data,
    reload = msgs.reload,
    error = msgs.error || (matchOrEnded ? "" : matchError),
    status = msgs.status || matchStatus,
    loading = msgs.loading || (!matchOrEnded && !matchError);
  const [text, setText] = useState(""),
    [err, setErr] = useState(""),
    [older, setOlder] = useState<Message[]>([]),
    [atStart, setAtStart] = useState(false),
    [busy, setBusy] = useState(""),
    [dialog, setDialog] = useState<"" | "profile" | "report" | "plan">(""),
    [planned, setPlanned] = useState<string>("");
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
  const composer = useRef<HTMLTextAreaElement>(null);
  async function send(e?: React.FormEvent, override?: string) {
    e?.preventDefault();
    const body = (override ?? text).trim();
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
      toast(`You unmatched ${name}. The chat is closed for both of you.`, "success");
      leave();
    } catch (e: any) {
      toast(e.message, "error");
    }
  }
  if (ended)
    return (
      <section className="dt-chat dt-chat--none">
        <h1 className="sr-only">Chat with {ended.name}</h1>
        <Empty art="chat" title={`Your match with ${ended.name} has ended`} text="The chat is closed and no more messages can be sent. You can still report a problem from Matches for 30 days." link="/matches" linkLabel="See your matches">
          <LinkButton to="/discover">Go to Discover</LinkButton>
        </Empty>
      </section>
    );
  if (error && !data)
    return (
      <section className="dt-chat dt-chat--none">
        <h1 className="sr-only">Chat</h1>
        {status === 404 || status === 400 ? (
          <Empty art="chat" title="This chat is not available" text="This link does not open one of your chats." link="/matches" linkLabel="See your matches" />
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
          <button type="button" className="dt-chat__who" onClick={() => setDialog("profile")} disabled={!match} title={name ? `See ${name}'s profile` : undefined}>
            <Face p={match?.profile} size={40} />
            <h1>{match ? <NameLine p={match.profile} /> : "Chat"}</h1>
            {match && <span className="sr-only">, see profile</span>}
          </button>
          {match && match.can_message && (
            <Button className="dt-chat__plan" icon={<CalendarHeart size={18} />} onClick={() => setDialog("plan")}>
              Plan a date
            </Button>
          )}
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
            <ListSkeleton rows={4} tone="pink" label="Loading messages" />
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
                  {match.can_message && (
                    <Starters
                      p={match.profile}
                      mine={me}
                      onPick={(t) => {
                        setText(t);
                        composer.current?.focus();
                      }}
                    />
                  )}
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
                      <p>{m.deleted_at ? <em>Message deleted</em> : <MessageText body={m.body} />}</p>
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
        {planned && <PlanSent summary={planned} onClose={() => setPlanned("")} />}
        <form className="dt-composer" onSubmit={send}>
          <textarea
            ref={composer}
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
      {dialog === "plan" && match && (
        <PlanDialog
          name={name || ""}
          onClose={() => setDialog("")}
          onSend={async (where, when) => {
            const label = new Date(when).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
            await send(undefined, `Date idea: ${where}, ${label}. Does that work for you?`);
            setDialog("");
            setPlanned([`Meeting: ${name}`, `Where: ${where}`, `When: ${label}`, "If you don't hear from me, please call me."].join("\n"));
          }}
        />
      )}
      {dialog === "report" && match && (
        <ReportDialog person={{ id: match.peer_id, name: match.profile.name }} onClose={() => setDialog("")} onBlocked={leave} />
      )}
    </>
  );
}

type Ended = { ended: true; conversation_id: string; ended_at: string; name: string };

/** Openers built from the other person's real profile: shared interests and their prompt answers. */
export function starters(p: Profile, mine?: Profile | null): string[] {
  const out: string[] = [];
  const shared = (p.interests || []).filter((x) => mine?.interests?.includes(x));
  if (shared[0]) out.push(`Hi ${p.name}! We both like ${shared[0].toLowerCase()}. What got you into it?`);
  const prompt = (p.prompts || []).find((x: { answer: string }) => x.answer?.trim());
  if (prompt) out.push(`I liked your answer to “${PROMPT_TEXT[prompt.id] || prompt.id}”. Tell me more?`);
  const other = (p.interests || []).find((x) => !shared.includes(x));
  if (other) out.push(`Hi ${p.name}! ${other} is on your profile. What do you like most about it?`);
  out.push(`Hi ${p.name}! What are you up to this weekend?`);
  return out.slice(0, 3);
}
function Starters({ p, mine, onPick }: { p: Profile; mine?: Profile | null; onPick: (t: string) => void }) {
  return (
    <div className="dt-starters" role="group" aria-label="Ideas for a first message">
      <small>Tap one to start, then make it yours:</small>
      {starters(p, mine).map((t) => (
        <button key={t} type="button" onClick={() => onPick(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/** Suggest a time and a public place; the plan goes into the chat as a message. */
function PlanDialog({ name, onClose, onSend }: { name: string; onClose: () => void; onSend: (where: string, when: string) => Promise<void> }) {
  const [where, setWhere] = useState(""),
    [when, setWhen] = useState(""),
    [busy, setBusy] = useState(false),
    [opened] = useState(() => Date.now());
  const ok = where.trim().length > 2 && Boolean(when) && new Date(when).getTime() > opened;
  const late = Boolean(when) && new Date(when).getTime() <= opened;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Plan a date with ${name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!ok}
            onClick={async () => {
              setBusy(true);
              try {
                await onSend(where.trim(), when);
              } finally {
                setBusy(false);
              }
            }}
          >
            Send the plan
          </Button>
        </>
      }
    >
      <div className="dt-plan">
        <Input label="Where" hint="A busy public place: a café, a bar, an event." value={where} maxLength={120} onChange={(e) => setWhere(e.target.value)} />
        <Input label="When" type="datetime-local" value={when} error={late ? "Pick a time that has not passed." : undefined} onChange={(e) => setWhen(e.target.value)} />
        <p className="dt-muted">
          No idea yet? <HostLink href="/events">See what&apos;s on</HostLink> and pick something to do together. {name} gets the plan as a message and can answer in the chat.
        </p>
      </div>
    </Modal>
  );
}

/** After a plan: tell a friend. The summary is only copied; nothing is sent for the member. */
function PlanSent({ summary, onClose }: { summary: string; onClose: () => void }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="dt-plansent" role="status">
      <CalendarHeart size={18} aria-hidden="true" />
      <p>
        <strong>Plan sent.</strong> Tell a friend where you&apos;ll be.
        {copied && <span> {copied}</span>}
      </p>
      <Button
        size="sm"
        icon={<Copy size={16} />}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(summary);
            setCopied("Copied. Paste it into a message to a friend.");
          } catch {
            setCopied("Copy is not available here. The Safety center has the same summary to select.");
          }
        }}
      >
        Copy for a friend
      </Button>
      <button type="button" className="dt-link" onClick={onClose} aria-label="Close this note">
        Done
      </button>
    </div>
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
