"use client";
import "@/app/detail-pages.css";
import { CoverCredit } from "@/components/cover-credit";
import { RemoteImg } from "@/components/remote-img";
import { coverAlt, outingCover } from "@/lib/media/covers";
import { GateButton } from "@/components/auth-gate";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { ModuleProps } from "../router";
import { ChatPanel } from "../soc-chat";
import { ErrorBox, OUTING_KIND_LABELS, SaveButton, Skeleton, useAction, useApi, when } from "../soc-ui";
import { ShareButton } from "@/components/share/share-button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { type Outing } from "./types";

export function OutingDetail({ id, me }: { id: string; me: ModuleProps["me"] }) {
  const askConfirm = useConfirm();
  const { data: o, error, loading, reload } = useApi<Outing>(`outings/${id}`);
  const act = useAction();
  const [message, setMessage] = useState(""),
    [invitee, setInvitee] = useState("");
  if (loading) return <Skeleton />;
  if (error || !o)
    return <ErrorBox error={error || "Outing not found."} onRetry={reload} />;
  const cover = outingCover(o);
  const live = o.status === "OPEN" || o.status === "FULL";
  async function go(path: string, data: unknown = {}) {
    if (await act.run(`outings/${id}/${path}`, data)) reload();
  }
  return (
    <div className="soc-page mdp-detail people-v3-page">
      <section className="people-v3-hero people-v3-hero--green"><span className="people-v3-icon">✦</span><div><span className="people-v3-kicker">Community outing</span><h1>{o.title}</h1><p>{when(o.startsAt, o.city.timezone)} · {o.city.name} · {o.size} going</p></div></section>
      <header className="mdp-head">
        <div className="mdp-cover">
          <RemoteImg src={cover.src} alt={coverAlt(cover, o.title)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={cover.ai} />
        </div>
        <div className="mdp-summary">
          <span className="mdp-kicker">{OUTING_KIND_LABELS[o.kind]}</span>
          <h2 className="soc-detail-title">{o.title}</h2>
          <p className="mdp-muted">
            {when(o.startsAt, o.city.timezone)} · {o.city.name}
            {o.venue && (
              <>
                {" "}
                · <Link href={`/venues/${o.venue.slug}`}>{o.venue.name}</Link>
              </>
            )}
          </p>
          <div className="soc-row">
            <span className="mdp-badge">
              {o.visibility === "PUBLIC" ? "Public" : "Invite only"}
            </span>
            <span
              className={"mdp-badge" + (o.status === "FULL" ? " soc-full" : "")}
            >
              {o.status === "OPEN"
                ? `${o.size}/${o.maxSize} going`
                : o.status.toLowerCase()}
            </span>
          </div>
          <ErrorBox error={act.error} />
          <div className="mdp-actions">
            {!me && (
              <GateButton action="go-together" title={`Sign up to join ${o.title}`} className="mdp-btn mdp-primary">
                Join
              </GateButton>
            )}
            {me &&
              !o.isHost &&
              live &&
              (o.myStatus === null ||
                o.myStatus === "LEFT" ||
                o.myStatus === "DECLINED") && (
                <form
                  className="soc-row soc-grow"
                  onSubmit={(e) => {
                    e.preventDefault();
                    go("request", { message });
                  }}
                >
                  <label className="soc-sr" htmlFor="req-msg">
                    Message to the host
                  </label>
                  <input
                    id="req-msg"
                    className="soc-input soc-grow"
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Say hi to the host (optional)"
                  />
                  <button
                    className="mdp-btn mdp-primary"
                    disabled={act.busy || o.status === "FULL"}
                  >
                    {o.status === "FULL" ? "Full" : "Ask to join"}
                  </button>
                </form>
              )}
            {o.myStatus === "REQUESTED" && (
              <span className="mdp-badge">
                Request sent, waiting for the host
              </span>
            )}
            {o.myStatus === "INVITED" && live && (
              <>
                <button
                  className="mdp-btn mdp-primary"
                  disabled={act.busy || o.status === "FULL"}
                  onClick={() => go("invitation", { action: "accept" })}
                >
                  Accept invite
                </button>
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => go("invitation", { action: "decline" })}
                >
                  Decline
                </button>
              </>
            )}
            {me &&
              !o.isHost &&
              ["ACCEPTED", "REQUESTED", "INVITED"].includes(o.myStatus ?? "") &&
              live && (
                <button
                  className="mdp-btn"
                  disabled={act.busy}
                  onClick={() => go("leave")}
                >
                  {o.myStatus === "ACCEPTED" ? "Leave outing" : "Withdraw"}
                </button>
              )}
            {o.isHost && live && (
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
            {live &&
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
              ) : null)}
            <SaveButton targetType="OUTING" targetId={o.id} name={o.title} />
          </div>
        </div>
      </header>
      <div className="mdp-columns">
        <div className="mdp-stack">
          <section className="mdp-card">
            <h2>About</h2>
            <p>Hosted by {o.host.name} in {o.city.name}</p>
            {o.event && (
              <p>
                For the event{" "}
                <Link href={`/events/${o.event.slug}`}>{o.event.title}</Link>
              </p>
            )}
            {o.description && <p className="soc-pre">{o.description}</p>}
          </section>
          <section className="mdp-card" aria-labelledby="members-h">
            <h2 id="members-h">Who’s going</h2>
            <div className="soc-row soc-line">
              <Avatar user={o.host} />
              <span className="soc-grow">
                {o.host.name} <span className="mdp-badge">Host</span>
              </span>
            </div>
            {o.members.map((m) => (
              <div key={m.user.id} className="soc-row soc-line">
                <Avatar user={m.user} />
                <span className="soc-grow">{m.user.name}</span>
                {o.isHost && live && (
                  <button
                    className="mdp-btn"
                    disabled={act.busy}
                    onClick={() => go("remove", { userId: m.user.id })}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            {o.isHost && o.pending.length > 0 && (
              <>
                <h3>Requests and invitations</h3>
                {o.pending.map((m) => (
                  <div key={m.user.id} className="soc-row soc-line">
                    <Avatar user={m.user} />
                    <div className="soc-grow">
                      {m.user.name}{" "}
                      <span className="mdp-badge">
                        {m.status === "REQUESTED" ? "wants to join" : "invited"}
                      </span>
                      {m.message && (
                        <div className="mdp-muted">“{m.message}”</div>
                      )}
                    </div>
                    {m.status === "REQUESTED" && (
                      <>
                        <button
                          className="mdp-btn mdp-primary"
                          disabled={act.busy || o.status === "FULL"}
                          onClick={() =>
                            go("respond", { userId: m.user.id, action: "accept" })
                          }
                        >
                          Accept
                        </button>
                        <button
                          className="mdp-btn"
                          disabled={act.busy}
                          onClick={() =>
                            go("respond", {
                              userId: m.user.id,
                              action: "decline",
                            })
                          }
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </>
            )}
            {o.isHost && live && (
              <form
                className="soc-row soc-invite"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await act.run(`outings/${id}/invite`, { username: invitee })
                  ) {
                    setInvitee("");
                    reload();
                  }
                }}
              >
                <label className="soc-sr" htmlFor="invitee">
                  Invite by username
                </label>
                <input
                  id="invitee"
                  className="soc-input soc-grow"
                  value={invitee}
                  onChange={(e) => setInvitee(e.target.value)}
                  placeholder="Invite by username"
                />
                <button
                  className="mdp-btn"
                  disabled={act.busy || !invitee.trim()}
                >
                  Invite
                </button>
              </form>
            )}
          </section>
        </div>
        <aside className="mdp-card soc-chat-side" aria-label="Outing chat">
          <h2>Group chat</h2>
          {o.conversationId && live ? (
            <ChatPanel conversationId={o.conversationId} compact />
          ) : (
            <p className="mdp-muted">
              The group chat opens for the host and accepted members only.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
