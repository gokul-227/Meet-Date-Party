"use client";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import { MessageCircle } from "lucide-react";
import { CoverCredit } from "@/components/cover-credit";
import { RemoteImg } from "@/components/remote-img";
import { coverAlt, wideCover } from "@/lib/media/covers";
import { GateButton } from "@/components/auth-gate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { ModuleProps } from "../router";
import { ChatPanel } from "../soc-chat";
import { ErrorBox, OUTING_KIND_LABELS, SaveButton, Skeleton, useAction, useApi, when } from "../soc-ui";
import { ShareButton } from "@/components/share/share-button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { type Outing } from "./types";
import { outingPicture } from "./cards";
import { ReportButton } from "@/components/safety/report-or-block";
import { outingOver } from "@/lib/discovery/social-logic";

export function OutingDetail({ id, me }: { id: string; me: ModuleProps["me"] }) {
  const askConfirm = useConfirm();
  const router = useRouter();
  const { data: o, error, loading, reload } = useApi<Outing>(`outings/${id}`);
  const act = useAction();
  const [message, setMessage] = useState(""),
    [invitee, setInvitee] = useState("");
  if (loading) return <Skeleton />;
  if (error || !o)
    return <ErrorBox error={error || "Outing not found."} onRetry={reload} />;
  const cover = outingPicture(o);
  const live = o.status === "OPEN" || o.status === "FULL";
  // After the date the group keeps its chat, but nobody new joins and nothing is left to cancel.
  const over = live && outingOver(o.startsAt);
  const open = live && !over;
  // After a block the outing (or the person) disappears for both sides.
  const leaveAfterBlock = () => router.replace("/go-together");
  async function go(path: string, data: unknown = {}) {
    if (await act.run(`outings/${id}/${path}`, data)) reload();
  }
  const inside = o.isHost || o.myStatus === "ACCEPTED";
  const hasGroup = inside && (!o.isHost || o.members.length > 0);
  const localDay = new Intl.DateTimeFormat("en-GB", { timeZone: o.city.timezone });
  const meetingToday = localDay.format(new Date(o.startsAt)) === localDay.format(new Date());
  const currentStep = over ? 3 : !hasGroup ? 0 : meetingToday ? 2 : 1;
  const planAgain =
    "/go-together/new?" +
    new URLSearchParams({ city: o.city.slug, title: o.title.slice(0, 80), ...(o.venue ? { venue: o.venue.slug } : {}) });
  const asks = o.pending.filter((m) => m.status === "REQUESTED"),
    invited = o.pending.filter((m) => m.status !== "REQUESTED");
  const left = o.maxSize - o.size;
  const share =
    open &&
    (o.visibility === "PUBLIC" ? (
      <ShareButton
        className="mdp-btn"
        path={`/outings/${o.id}`}
        title={o.title}
        text={`Want to come along? ${o.title}, ${when(o.startsAt, o.city.timezone)} in ${o.city.name}`}
        label={me ? "Invite friends" : "Share"}
        note={o.isHost ? "Friends sign up free and ask to join. You approve each request." : "Friends sign up free and ask the host to join."}
      />
    ) : o.isHost ? (
      <ShareButton
        className="mdp-btn"
        path="/join"
        title="Join me on Meet-Date-Party"
        text={`Join me on Meet-Date-Party and send me your username, so I can invite you to "${o.title}".`}
        label="Invite friends"
        note="This outing is invite only, so the link does not open it. Once friends have an account, invite them below by username."
      />
    ) : null);
  const leave = (label: string) => (
    <button className="mdp-btn" disabled={act.busy} onClick={() => go("leave")}>
      {label}
    </button>
  );
  const openChat = o.conversationId && (
    <a className="mdp-btn mdp-primary" href="#group-chat">
      <MessageCircle size={20} aria-hidden /> Open group chat
    </a>
  );
  return (
    <div className={`soc-page mdp-detail evj goj${inside ? " goj--in" : ""}`}>
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover">
          <RemoteImg src={wideCover(cover.src)} alt={coverAlt(cover, o.title)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={cover.ai} />
        </div>
        <nav className="evj-crumbs" aria-label="Breadcrumb">
          <Link href="/go-together">‹ Go together</Link>
          {o.event && <Link href={`/events/${o.event.slug}`}>Event page</Link>}
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title">
            <div>
              <p className="ev-head__when">{when(o.startsAt, o.city.timezone)}</p>
              <h1>{o.title}</h1>
              <p className="ev-head__place">
                {o.venue ? <Link href={`/venues/${o.venue.slug}`}>{o.venue.name}</Link> : o.city.name}
                {o.event && !o.title.includes(o.event.title) && ` · For ${o.event.title}`}
              </p>
              <p className="ev-badges">
                <span className="mdp-badge">{OUTING_KIND_LABELS[o.kind]}</span>
                {o.visibility !== "PUBLIC" && <span className="mdp-badge">Invite only</span>}
                <span className="mdp-badge">{o.status === "OPEN" ? `${left} ${left === 1 ? "spot" : "spots"} left` : o.status === "FULL" ? "Full" : o.status === "CANCELED" ? "Canceled" : "Closed"}</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {live && me && (inside || !over) && (
        <ol className="outing-steps" aria-label="Outing progress">
          {(o.isHost ? ["Invite", "Group chat", "Meet"] : ["Join", "Group chat", "Meet"]).map((step, index) => (
            <li key={step} aria-current={index === currentStep ? "step" : undefined} data-done={index < currentStep || undefined}>
              {index < currentStep ? <span aria-hidden>✓ </span> : `${index + 1}. `}
              {step}
              {index < currentStep && <span className="sr-only"> (done)</span>}
            </li>
          ))}
        </ol>
      )}
      <section className="evj-next goj-next" aria-labelledby="goj-next">
        {!live ? (
          <>
            <h2 id="goj-next">{o.status === "CANCELED" ? "This outing was canceled." : "This outing is over."}</h2>
            <div className="mdp-actions">
              <Link className="mdp-btn mdp-primary" href="/go-together">
                Find another one
              </Link>
            </div>
          </>
        ) : over ? (
          <>
            <h2 id="goj-next">{inside ? `You met on ${when(o.startsAt, o.city.timezone)}` : "This outing has already happened."}</h2>
            {inside && <p>The group chat stays open for photos and thanks.</p>}
            <div className="mdp-actions">
              {inside && openChat}
              {me ? (
                <Link className={`mdp-btn${inside ? "" : " mdp-primary"}`} href={inside ? planAgain : "/go-together"}>
                  {inside ? "Plan another outing" : "Find another one"}
                </Link>
              ) : (
                <Link className="mdp-btn mdp-primary" href="/go-together">
                  Find another one
                </Link>
              )}
            </div>
          </>
        ) : !me ? (
          <>
            <h2 id="goj-next">Want to come along?</h2>
            <p>{o.host.name} says yes or no to each request.</p>
            <div className="mdp-actions">
              <GateButton action="go-together" title={`Sign up to join ${o.title}`} className="mdp-btn mdp-primary">
                Join
              </GateButton>
              {share}
            </div>
          </>
        ) : o.isHost && asks.length > 0 ? (
          <>
            <h2 id="goj-next">{asks.length === 1 ? `${asks[0].user.name} wants to join` : `${asks.length} people want to join`}</h2>
            <ul className="goj-asks">
              {asks.map((m) => (
                <li key={m.user.id}>
                  <Avatar user={m.user} large />
                  <div className="soc-grow">
                    <b>{m.user.name}</b>
                    {m.message && <p>“{m.message}”</p>}
                  </div>
                  <div className="soc-answer">
                    <button className="mdp-btn mdp-primary" disabled={act.busy || o.status === "FULL"} onClick={() => go("respond", { userId: m.user.id, action: "accept" })}>
                      Accept
                    </button>
                    <button className="mdp-btn" disabled={act.busy} onClick={() => go("respond", { userId: m.user.id, action: "decline" })}>
                      Decline
                    </button>
                    <ReportButton targetType="USER" targetId={m.user.id} person={m.user} label="Report" onBlocked={reload} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : o.isHost ? (
          <>
            <h2 id="goj-next">{meetingToday ? `Today, ${when(o.startsAt, o.city.timezone)}` : o.members.length > 0 ? "Your group is ready" : "Invite someone to join"}</h2>
            {meetingToday && o.description && <p className="soc-pre goj-text">{o.description}</p>}
            <div className="mdp-actions">
              {o.members.length > 0 && openChat}
              {share}
              {o.event && o.status === "OPEN" && (
                <Link className="mdp-btn" href={`/go-together/event/${o.event.id}`}>
                  See who wants company
                </Link>
              )}
            </div>
          </>
        ) : o.myStatus === "ACCEPTED" ? (
          <>
            <h2 id="goj-next">{meetingToday ? `Today, ${when(o.startsAt, o.city.timezone)}` : "You’re in. Plan the details together."}</h2>
            {meetingToday && o.description && <p className="soc-pre goj-text">{o.description}</p>}
            <div className="mdp-actions">
              {openChat}
              {share}
              {leave("Leave outing")}
            </div>
          </>
        ) : o.myStatus === "REQUESTED" ? (
          <>
            <h2 id="goj-next">Request sent. {o.host.name} decides next.</h2>
            <p>We’ll tell you as soon as there is an answer.</p>
            <div className="mdp-actions">{leave("Withdraw")}</div>
          </>
        ) : o.myStatus === "INVITED" ? (
          <>
            <h2 id="goj-next">{o.host.name} wants you to come</h2>
            <div className="mdp-actions">
              <button className="mdp-btn mdp-primary" disabled={act.busy || o.status === "FULL"} onClick={() => go("invitation", { action: "accept" })}>
                Accept invite
              </button>
              <button className="mdp-btn" disabled={act.busy} onClick={() => go("invitation", { action: "decline" })}>
                Decline
              </button>
            </div>
          </>
        ) : o.myStatus === "DECLINED" ? (
          <>
            <h2 id="goj-next">The host declined your request.</h2>
            <div className="mdp-actions">
              <Link className="mdp-btn mdp-primary" href={o.event ? `/go-together/event/${o.event.id}` : "/go-together"}>
                Find another group
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2 id="goj-next">{o.status === "FULL" ? "This group is full." : "Want to come along?"}</h2>
            <form
              className="goj-ask"
              onSubmit={(e) => {
                e.preventDefault();
                go("request", { message });
              }}
            >
              <input
                aria-label="Message to the host"
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`Say hi to ${o.host.name} (optional)`}
              />
              <button className="mdp-btn mdp-primary" disabled={act.busy || o.status === "FULL"}>
                {o.status === "FULL" ? "Full" : "Ask to join"}
              </button>
            </form>
            {share}
          </>
        )}
        {o.isHost && open && (
          <form
            className="goj-ask"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act.run(`outings/${id}/invite`, { username: invitee })) {
                setInvitee("");
                reload();
              }
            }}
          >
            <input aria-label="Invite by username" value={invitee} onChange={(e) => setInvitee(e.target.value)} placeholder="Invite by username" />
            <button className="mdp-btn" disabled={act.busy || !invitee.trim()}>
              Invite
            </button>
          </form>
        )}
        <ErrorBox error={act.error} />
      </section>

      <div className="mdp-columns">
        <div className="mdp-stack">
          {o.description && !(meetingToday && open && inside) && (
            <section className="mdp-card" id="outing-plan">
              <h2>The plan</h2>
              <p className="soc-pre goj-text">{o.description}</p>
            </section>
          )}
          <section className="mdp-card" aria-labelledby="members-h">
            <h2 id="members-h">{open ? "Who’s going" : over ? "Who went" : "Group members"}</h2>
            <ul className="goj-crew">
              <li>
                <Avatar user={o.host} large />
                <b>{o.host.name}</b>
                <small>Host</small>
                {me && !o.isHost && o.host.username && <ReportButton targetType="USER" targetId={o.host.id} person={o.host} label="Report" onBlocked={leaveAfterBlock} />}
              </li>
              {o.members.map((m) => (
                <li key={m.user.id}>
                  <Avatar user={m.user} large />
                  <b>{m.user.name}</b>
                  {m.user.id === me?.id && <small>You</small>}
                  {me && m.user.id !== me.id && <ReportButton targetType="USER" targetId={m.user.id} person={m.user} label="Report" onBlocked={reload} />}
                  {o.isHost && open && (
                    <button className="mdp-btn" disabled={act.busy} onClick={() => go("remove", { userId: m.user.id })}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
              {o.isHost &&
                open &&
                invited.map((m) => (
                  <li key={m.user.id} className="goj-crew__wait">
                    <Avatar user={m.user} large />
                    <b>{m.user.name}</b>
                    <small>Invited</small>
                  </li>
                ))}
            </ul>
          </section>
          <div className="goj-foot">
            <SaveButton targetType="OUTING" targetId={o.id} name={o.title} />
            {me && !o.isHost && <ReportButton targetType="OUTING" targetId={o.id} person={o.host.username ? o.host : null} onBlocked={leaveAfterBlock} />}
            {o.isHost && open && (
              <button
                className="mdp-btn soc-danger"
                disabled={act.busy}
                onClick={async () => {
                  if (await askConfirm({ title: "Cancel this outing?", message: "It is canceled for everyone who joined.", confirmLabel: "Cancel outing", cancelLabel: "Keep outing", danger: true })) go("cancel");
                }}
              >
                Cancel outing
              </button>
            )}
          </div>
        </div>
        <aside id="group-chat" className="mdp-card soc-chat-side" aria-label="Outing chat">
          <h2>Group chat</h2>
          {o.conversationId && live ? (
            <ChatPanel conversationId={o.conversationId} compact />
          ) : (
            <p className="mdp-muted">{live ? "Opens for you once the host accepts." : o.status === "CANCELED" ? "This outing was canceled, so its group chat is closed." : "This outing is over, so its group chat is closed."}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
