import { wallClock } from "./discovery/occurrences";
import { safeTimezone } from "./discovery/events-dates";

type Schedule = { startsAt: Date; timezone: string; endsAt: Date | null; tags?: string[]; sourceKey?: string | null };

export function isAllDay(e: Schedule) {
  return !!e.tags?.includes("all-day") || (!!e.sourceKey && !e.endsAt &&
    wallClock(e.startsAt, safeTimezone(e.timezone)).toISOString().slice(11) === "00:00:00.000Z");
}

// An iCalendar end is exclusive. A feed ending at 23:59 includes that date.
export function calendarDates(e: Schedule) {
  const zone = safeTimezone(e.timezone);
  const start = wallClock(e.startsAt, zone);
  const end = e.endsAt && e.endsAt > e.startsAt ? wallClock(new Date(+e.endsAt - 1), zone) : start;
  return { start: start.toISOString().slice(0, 10), end: new Date(+end + 86400000).toISOString().slice(0, 10) };
}
