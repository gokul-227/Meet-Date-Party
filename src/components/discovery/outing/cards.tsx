"use client";
import "@/app/go-journey.css";
import { RemoteImg } from "@/components/remote-img";
import { eventCover, outingCover } from "@/lib/media/covers";
import { Check } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { OUTING_KIND_LABELS, when } from "../soc-ui";
import { type Outing, type Person } from "./types";

/** An outing for an event wears the event's picture, so people recognise it. */
export const outingPicture = (o: Pick<Outing, "id" | "event">) => (o.event?.category ? eventCover(o.event) : outingCover({ id: o.event?.slug ?? o.id }));

const MINE: Record<string, string> = { HOST: "You host", ACCEPTED: "You're in", REQUESTED: "Waiting for the host", INVITED: "You're invited", DECLINED: "Declined", LEFT: "You left" };

export function OutingCard({ o }: { o: Outing }) {
  const left = o.maxSize - o.size;
  return (
    <Link className="goj-plan soc-outing" href={`/outings/${o.id}`}>
      <RemoteImg className="soc-outing-img" src={outingPicture(o).src} alt="" fill sizes="(max-width: 600px) 100vw, 400px" />
      {o.myStatus && MINE[o.myStatus] && <em>{MINE[o.myStatus]}</em>}
      <time dateTime={o.startsAt}>{when(o.startsAt, o.city.timezone)}</time>
      <strong>{o.title}</strong>
      <span>
        {OUTING_KIND_LABELS[o.kind] ?? o.kind} · {o.city.name}
      </span>
      <span className="goj-plan__who">
        <Avatar user={o.host} />
        {o.members.slice(0, 3).map((m) => (
          <Avatar key={m.user.id} user={m.user} />
        ))}
        <b>{o.status === "CANCELED" ? "Canceled" : o.status === "FULL" ? "Full" : `${left} ${left === 1 ? "spot" : "spots"} left`}</b>
      </span>
    </Link>
  );
}

export function PersonCard({ p, action }: { p: Person; action?: React.ReactNode }) {
  return (
    <article className="mdp-card goj-person">
      <Avatar user={p.user} large />
      <strong>{p.user.name}</strong>
      {p.headline && <p>{p.headline}</p>}
      <span className="goj-score" title="Compatibility score: shared interests, music, intents and home city">
        {p.score} match
      </span>
      {p.reasons.length > 0 && (
        <ul aria-label="Why you match">
          {p.reasons.map((r) => (
            <li key={r}>
              <Check size={14} aria-hidden="true" /> {r}
            </li>
          ))}
        </ul>
      )}
      {action}
    </article>
  );
}
