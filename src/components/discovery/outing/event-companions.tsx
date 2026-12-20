"use client";
import Link from "next/link";
import { useState } from "react";
import type { ModuleProps } from "../router";
import { Empty, ErrorBox, SignInPrompt, Skeleton, useAction, useApi, when } from "../soc-ui";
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
    event: { id: string; title: string; slug: string; startsAt: string; timezone: string };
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
  return (
    <div className="soc-page people-v3-page">
      <section className="people-v3-hero people-v3-hero--pink"><span className="people-v3-art" aria-hidden="true"><svg viewBox="0 0 180 100"><rect width="180" height="100" rx="22" fill="#ffe8ef"/><circle cx="54" cy="42" r="16" fill="#8b5cf6"/><circle cx="126" cy="42" r="16" fill="#ff7a00"/><path d="M27 92q4-35 27-35t27 35m18 0q4-35 27-35t27 35" fill="#0866ff"/><path d="M90 53c-18-15-29 5 0 22 29-17 18-37 0-22" fill="#e4405f"/></svg></span><div><span className="people-v3-kicker">People going together</span><h1>{data.event.title}</h1><p>{when(data.event.startsAt, data.event.timezone)} · {data.lookingCount} looking for company · {data.outings.length} open groups</p></div></section>
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Find someone to go with</span>
          <h1>{data.event.title}</h1>
          <p className="mdp-muted">
            {when(data.event.startsAt, data.event.timezone)} · {data.lookingCount}{" "}
            {data.lookingCount === 1 ? "person is" : "people are"} looking for
            company · {data.outings.length} open group
            {data.outings.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="soc-row">
          <Link className="mdp-btn" href={`/events/${data.event.slug}`}>
            Event page
          </Link>
          {me && data.me?.rsvp?.status === "GOING" && (
            <button
              className="mdp-btn"
              disabled={act.busy}
              onClick={async () => {
                const r = await act.run<{ conversationId: string }>(
                  `chats/event/${data.event.id}/join`,
                );
                if (r) window.location.href = `/chats/${r.conversationId}`;
              }}
            >
              Event chat
            </button>
          )}
          {me && (
            <Link
              className="mdp-btn mdp-primary"
              href={`/go-together/new?event=${data.event.id}`}
            >
              Start a group
            </Link>
          )}
        </div>
      </header>
      {me &&
        data.me &&
        (!data.me.optedIn || !data.me.rsvp?.lookingForCompany) && (
          <div className="mdp-card soc-note">
            To appear here yourself: turn on “Show me in Go Together” in{" "}
            <Link href="/go-together/settings">your profile</Link>, then RSVP to
            the event and tick “looking for company”.
          </div>
        )}
      <ErrorBox error={act.error} />
      <h2>Open groups</h2>
      {data.outings.length === 0 ? (
        <Empty title="No open groups yet">
          Start one and people going to this event can ask to join.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.outings.map((o) => (
            <OutingCard key={o.id} o={o} />
          ))}
        </div>
      )}
      <h2>Compatible people</h2>
      {!me ? (
        <SignInPrompt what="see who is looking for company" />
      ) : data.people.length === 0 ? (
        <Empty title="Nobody has opted in for this event yet">
          People appear when they RSVP with “looking for company” and have opted
          in to Go Together.
        </Empty>
      ) : (
        <div className="mdp-grid">
          {data.people.map((p) => (
            <PersonCard
              key={p.user.id}
              p={p}
              action={
                sent[p.user.id] ? (
                  <Link
                    className="mdp-btn"
                    href={`/outings/${sent[p.user.id]}`}
                  >
                    Request sent · view outing
                  </Link>
                ) : (
                  <button
                    className="mdp-btn mdp-primary"
                    disabled={act.busy}
                    onClick={() => request(p.user.id)}
                  >
                    {p.outingId
                      ? "Ask to join their group"
                      : "Ask to go together"}
                  </button>
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
