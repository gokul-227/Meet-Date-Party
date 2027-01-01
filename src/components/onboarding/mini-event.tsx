// Compact event tile shared by the personalised Home (client) and the logged-out landing (server).
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { eventCover } from "@/lib/media/covers";
import { dayOnlyLabel } from "@/lib/day-only";

export type MiniEvent = { allDay?: boolean; timeNotGiven?: boolean; slug: string; title: string; startsAt: string; timezone: string; place: string; imageUrl: string; category?: string };


export function when(iso: string, tz: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
  } catch {
    return new Date(iso).toUTCString().slice(0, 22);
  }
}

function dateParts(iso: string, tz: string) {
  try {
    const d = new Date(iso);
    const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: tz }).format(d).toUpperCase();
    const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: tz }).format(d);
    return { month, day };
  } catch {
    const d = new Date(iso);
    return { month: d.toUTCString().slice(8, 11).toUpperCase(), day: String(d.getUTCDate()) };
  }
}

export function MiniEventTile({ e }: { e: MiniEvent }) {
  const dp = dateParts(e.startsAt, e.timezone);
  return (
    <Link className="hfy-ev" href={`/events/${e.slug}`}>
      <div className="mdp-tile-media ev-media">
        <RemoteImg src={eventCover(e).src} width={480} height={270} sizes="(max-width: 600px) 100vw, 280px" />
        <span className="ev-date-badge" aria-hidden="true">
          <b>{dp.month}</b>
          <strong>{dp.day}</strong>
        </span>
      </div>
      <time dateTime={e.startsAt}>{e.allDay ? dp.day + " " + dp.month + " · " + dayOnlyLabel(e) : when(e.startsAt, e.timezone)}</time>
      <strong>{e.title}</strong>
      {e.place && e.place !== e.title && <small>{e.place}</small>}
    </Link>
  );
}
