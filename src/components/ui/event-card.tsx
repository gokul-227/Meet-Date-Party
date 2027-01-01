/* Event covers: next/image via RemoteImg (known import hosts optimized, others unoptimized). */
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";
import { eventCover } from "@/lib/media/covers";
import { Check, Star } from "lucide-react";
import { Button } from "./button";
import { Card } from "./card";
import { dayOnlyLabel } from "@/lib/day-only";

export type EventCardData = {
  href: string;
  title: string;
  allDay?: boolean;
  timeNotGiven?: boolean;
  startsAt: string;
  timezone?: string;
  imageUrl?: string | null;
  category?: string | null;
  venue?: string | null;
  city?: string | null;
  interested?: number;
  going?: number;
};

/**
 * Event tile: cover image with date badge, date line, title, venue, counts and Interested / Going buttons.
 * RSVP buttons show when `onRsvp` is passed; `rsvp` is the viewer's current status.
 */
export function EventCard({
  event,
  rsvp,
  onRsvp,
  busy,
  locale = "en-GB",
  dayOnly,
}: {
  event: EventCardData;
  rsvp?: string | null;
  onRsvp?: (status: "INTERESTED" | "GOING" | "NONE") => void;
  busy?: boolean;
  /** Date language, and the words for an event without a start time, on pages that are not in English. */
  locale?: string;
  dayOnly?: string;
}) {
  const d = new Date(event.startsAt);
  const tz = event.timezone;
  const month = d.toLocaleDateString(locale, { month: "short", timeZone: tz });
  const day = d.toLocaleDateString(locale, { day: "numeric", timeZone: tz });
  const when = event.allDay ? d.toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: tz }) + " · " + (dayOnly ?? dayOnlyLabel(event)) : d.toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz });
  const where = [event.venue, event.city].filter(Boolean).join(" · ");
  const counts = [
    event.interested ? `${event.interested} interested` : "",
    event.going ? `${event.going} going` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Card as="article" className="ui-event">
      <Link className="ui-event__cover" href={event.href} tabIndex={-1} aria-hidden="true">
        <RemoteImg src={eventCover({ imageUrl: event.imageUrl, category: event.category, title: event.title, slug: event.href }).src} width={640} height={360} sizes="(max-width: 600px) 100vw, 340px" />
        <span className="ui-event__date">
          <b>{month}</b>
          <span>{day}</span>
        </span>
      </Link>
      <div className="ui-event__body">
        <span className="ui-event__when">{when}</span>
        <Link className="ui-event__title" href={event.href}>
          {event.title}
        </Link>
        {where && <span className="ui-event__venue">{where}</span>}
        {counts && <span className="ui-event__stats">{counts}</span>}
      </div>
      {onRsvp && (
        <div className="ui-event__actions">
          <Button
            variant={rsvp === "INTERESTED" ? "soft" : "secondary"}
            size="sm"
            aria-pressed={rsvp === "INTERESTED"}
            disabled={busy}
            icon={<Star size={16} fill={rsvp === "INTERESTED" ? "currentColor" : "none"} />}
            onClick={() => onRsvp(rsvp === "INTERESTED" ? "NONE" : "INTERESTED")}
          >
            Interested
          </Button>
          <Button
            variant={rsvp === "GOING" ? "primary" : "secondary"}
            size="sm"
            aria-pressed={rsvp === "GOING"}
            disabled={busy}
            icon={<Check size={16} />}
            onClick={() => onRsvp(rsvp === "GOING" ? "NONE" : "GOING")}
          >
            Going
          </Button>
        </div>
      )}
    </Card>
  );
}
