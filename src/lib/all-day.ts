import { wallClock } from "./discovery/occurrences";
import { safeTimezone, zonedToUtc } from "./discovery/events-dates";

type Schedule = { startsAt: Date; timezone: string; endsAt: Date | null; tags?: string[]; sourceKey?: string | null };

/** Tagged all day, or from local midnight for a day or longer, or an imported date without any time. */
export function isAllDay(e: Schedule) {
  if (e.tags?.includes("all-day")) return true;
  if (e.endsAt ? +e.endsAt - +e.startsAt < 86400000 : !e.sourceKey) return false;
  return wallClock(e.startsAt, safeTimezone(e.timezone)).toISOString().slice(11) === "00:00:00.000Z";
}

/** A date without a time that the source did not call all day (an imported event at local midnight, no end). */
export const timeNotGiven = (e: Schedule) => isAllDay(e) && !e.endsAt && !e.tags?.includes("all-day");

// An iCalendar end is exclusive. A feed ending at 23:59 includes that date.
export function calendarDates(e: Schedule) {
  const zone = safeTimezone(e.timezone);
  const start = wallClock(e.startsAt, zone);
  const end = e.endsAt && e.endsAt > e.startsAt ? wallClock(new Date(+e.endsAt - 1), zone) : start;
  return { start: start.toISOString().slice(0, 10), end: new Date(+end + 86400000).toISOString().slice(0, 10) };
}

export function effectiveEnd(e: Schedule) {
  if (e.endsAt) return e.endsAt;
  if (!isAllDay(e)) return new Date(+e.startsAt + 6 * 3600000);
  const local = wallClock(e.startsAt, safeTimezone(e.timezone));
  return zonedToUtc(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate() + 1, 0, 0, safeTimezone(e.timezone));
}

export function longRunning(e: Pick<Schedule, "startsAt" | "endsAt">) {
  return !!e.endsAt && +e.endsAt - +e.startsAt > 14 * 86400000;
}
