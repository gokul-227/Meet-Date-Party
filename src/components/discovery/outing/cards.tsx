"use client";
import { RemoteImg } from "@/components/remote-img";
import { outingCover } from "@/lib/media/covers";
import { Check } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { OUTING_KIND_LABELS, when } from "../soc-ui";
import { type Outing, type Person } from "./types";

export function OutingCard({ o }: { o: Outing }) {
  return (
    <Link className="mdp-tile soc-outing" href={`/outings/${o.id}`}>
      <div className="soc-outing-cover" aria-hidden="true">
        <RemoteImg className="soc-outing-img" src={outingCover({ id: o.event?.slug ?? o.id }).src} fill sizes="(max-width: 600px) 100vw, 360px" />
        <span className="soc-date">
          <small>
            {new Date(o.startsAt).toLocaleString("en-GB", { timeZone: o.city.timezone, month: "short" })}
          </small>
          {new Date(o.startsAt).toLocaleString("en-GB", { timeZone: o.city.timezone, day: "numeric" })}
        </span>
      </div>
      <div className="mdp-tile-body">
        <span className="mdp-kicker">
          {OUTING_KIND_LABELS[o.kind] ?? o.kind}
        </span>
        <strong>{o.title}</strong>
        <span className="mdp-muted">
          {when(o.startsAt, o.city.timezone)} · {o.city.name}
        </span>
        {o.event && <span className="mdp-muted">For: {o.event.title}</span>}
        <div className="soc-row">
          <Avatar user={o.host} />
          <span>Hosted by {o.host.name}</span>
        </div>
        <div className="soc-row">
          <span
            className={"mdp-badge" + (o.status === "FULL" ? " soc-full" : "")}
          >
            {o.status === "FULL" ? "Full" : `${o.size}/${o.maxSize} going`}
          </span>
          {o.myStatus && (
            <span className="mdp-badge soc-mine-badge">
              {o.myStatus === "HOST" ? "You host" : o.myStatus.toLowerCase()}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function PersonCard({
  p,
  action,
}: {
  p: Person;
  action?: React.ReactNode;
}) {
  return (
    <article className="mdp-card soc-person">
      <div className="soc-row">
        <Avatar user={p.user} />
        <div>
          <strong>{p.user.name}</strong>
          {p.headline && <div className="mdp-muted">{p.headline}</div>}
        </div>
        <span
          className="soc-score"
          title="Compatibility score: shared interests, music, intents and home city"
        >
          {p.score}
          <small>match</small>
        </span>
      </div>
      {p.reasons.length > 0 ? (
        <ul className="soc-reasons" aria-label="Why you match">
          {p.reasons.map((r) => (
            <li key={r}><Check size={14} aria-hidden="true" /> {r}</li>
          ))}
        </ul>
      ) : (
        <p className="mdp-muted soc-small">
          No shared interests yet. Add interests in your profile settings to
          improve matches.
        </p>
      )}
      {action}
    </article>
  );
}
