"use client";
import "@/app/detail-pages.css";
import "@/app/event-journey.css";
import { CoverCredit } from "@/components/cover-credit";
import { RemoteImg } from "@/components/remote-img";
import { coverAlt, eventCover, wideCover } from "@/lib/media/covers";
import { CircleCheck, Hand, MessageCircle, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ModuleProps } from "../router";
import { ErrorBox, SignInPrompt, Skeleton, useAction, useApi, when } from "../soc-ui";
import { type Outing, type Person } from "./types";
import { OutingCard, PersonCard } from "./cards";

export function EventCompanions({
  eventId,
  me,
}: {
  eventId: string;
  me: ModuleProps["me"];
}) {
  const { data, error, loading, reload } = useApi<{
    event: { id: string; title: string; slug: string; startsAt: string; timezone: string; category?: string; imageUrl?: string | null };
    lookingCount: number;
    people: Person[];
    outings: Outing[];
    me: {
      rsvp: { status: string; lookingForCompany: boolean } | null;
      optedIn: boolean;
    } | null;
  }>(`go-together/event/${eventId}`);
  const act = useAction();
  const [sent, setSent] = useState<Record<string, string>>({});
  if (loading) return <Skeleton />;
  if (error || !data)
    return <ErrorBox error={error || "Event not found."} onRetry={reload} />;
  async function request(userId: string) {
    const r = await act.run<{ outingId: string; status: string }>(
      "go-together/request",
      { eventId, userId },
    );
    if (r) setSent((s) => ({ ...s, [userId]: r.outingId }));
  }
  // B5: becoming findable used to take three settings on two pages; this does all three at once.
  async function wantCompany() {
    if (!data?.me) return;
    if (!data.me.optedIn && !(await act.run("profile/me", { showInGoTogether: true }))) return;
    const status = data.me.rsvp && ["GOING", "INTERESTED"].includes(data.me.rsvp.status) ? data.me.rsvp.status : "INTERESTED";
    if (await act.run(`events/${eventId}/rsvp`, { status, lookingForCompany: true })) reload();
  }
  const onList = !!data.me?.optedIn && !!data.me.rsvp?.lookingForCompany;
  const going = data.me?.rsvp?.status === "GOING";
  const cover = eventCover(data.event);
  const startGroup = `/go-together/new?event=${data.event.id}`;
  const nobody = !!me && data.people.length === 0 && data.outings.length === 0;
  return (
    <div className="soc-page mdp-detail evj goj">
      <header className="mdp-head ev-head evj-hero">
        <div className="mdp-cover">
          <RemoteImg src={wideCover(cover.src)} alt={coverAlt(cover, data.event.title)} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={cover.ai} />
        </div>
        <nav className="evj-crumbs" aria-label="Breadcrumb">
          <Link href={`/events/${data.event.slug}`}>‹ Event page</Link>
        </nav>
        <div className="mdp-event-body">
          <div className="ev-head__title">
            <div>
              <p className="ev-head__when">{when(data.event.startsAt, data.event.timezone)}</p>
              <h1>
                <small>Go together to</small> {data.event.title}
              </h1>
              <p className="ev-head__place">
                {data.lookingCount === 0 ? "Be the first to look for company" : `${data.lookingCount} ${data.lookingCount === 1 ? "person is" : "people are"} looking for company`}
                {data.outings.length > 0 && ` · ${data.outings.length} open ${data.outings.length === 1 ? "group" : "groups"}`}
              </p>
            </div>
          </div>
          {me && (
            <div className="ev-head__bar">
              <div className="mdp-actions">
                {onList ? (
                  <p className="goj-listed">
                    <CircleCheck size={22} aria-hidden /> You’re on the list
                  </p>
                ) : (
                  <button className="mdp-btn mdp-primary" disabled={act.busy} onClick={wantCompany}>
                    <Hand size={20} aria-hidden /> I want company for this event
                  </button>
                )}
                <Link className={`mdp-btn${onList && !nobody ? " mdp-primary" : ""}`} href={startGroup}>
                  <UsersRound size={20} aria-hidden /> Start a group
                </Link>
                {going && (
                  <button
                    className="mdp-btn"
                    disabled={act.busy}
                    onClick={async () => {
                      const r = await act.run<{ conversationId: string }>(`chats/event/${data.event.id}/join`);
                      if (r) window.location.href = `/chats/${r.conversationId}`;
                    }}
                  >
                    <MessageCircle size={20} aria-hidden /> Event chat
                  </button>
                )}
              </div>
              <p className="goj-note">
                {onList ? "People going to this event can now ask you. " : "Shows you to people going to this event. Never your location. "}
                <Link href="/go-together/settings">Privacy</Link>
              </p>
            </div>
          )}
        </div>
      </header>
      <ErrorBox error={act.error} />
      {nobody ? (
        <section className="goj-first">
          <h2>{onList ? "You’re first. Get the group going." : "Nobody here yet. Start it."}</h2>
          <p>Others going to this event see your group and ask to join. You say yes or no.</p>
          <Link className="mdp-btn mdp-primary" href={startGroup}>
            <UsersRound size={20} aria-hidden /> Start a group
          </Link>
        </section>
      ) : (
        <>
          {(!me || data.people.length > 0) && (
            <section aria-labelledby="goj-people">
              <h2 id="goj-people">Compatible people</h2>
              {!me ? (
                <SignInPrompt what="see who is looking for company" />
              ) : (
                <div className="goj-people">
                  {data.people.map((p) => (
                    <PersonCard
                      key={p.user.id}
                      p={p}
                      action={
                        sent[p.user.id] ? (
                          <Link className="mdp-btn" href={`/outings/${sent[p.user.id]}`}>
                            <CircleCheck size={18} aria-hidden /> Asked. Open the plan
                          </Link>
                        ) : (
                          <button className="mdp-btn mdp-primary" disabled={act.busy} onClick={() => request(p.user.id)}>
                            {p.outingId ? "Ask to join their group" : "Ask to go together"}
                          </button>
                        )
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}
          {data.outings.length > 0 && (
            <section aria-labelledby="goj-groups">
              <h2 id="goj-groups">Open groups</h2>
              <div className="goj-plans">
                {data.outings.map((o) => (
                  <OutingCard key={o.id} o={o} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
