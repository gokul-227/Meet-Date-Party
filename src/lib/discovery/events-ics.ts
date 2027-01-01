import { calendarDates } from "@/lib/all-day";
// RFC 5545 iCalendar builder for a single event (download via GET /api/events/:id/ics).

import { safeTimezone } from "./events-dates";
import { wallClock } from "./occurrences";

export type IcsEvent = {
  allDay?: boolean;
  sequence?: number;
  timezone?: string;
  skipped?: string[];
  id: string;
  title: string;
  description: string;
  startsAt: Date;
  endsAt: Date | null;
  location: string;
  url: string;
  recurrence: string;
  status: string;
  updatedAt: Date;
};

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold lines longer than 75 octets (CRLF + space), never splitting a UTF-8 sequence. */
export function foldLine(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "",
    limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) {
      parts.push(cur);
      cur = "";
      limit = 74;
    }
    cur += ch;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

function entry(e: IcsEvent) {
  const end = e.endsAt ?? new Date(e.startsAt.getTime() + 3 * 3600000);
  const zone = e.recurrence && e.timezone ? safeTimezone(e.timezone) : "UTC";
  const dates = e.allDay ? calendarDates({ ...e, timezone: e.timezone ?? "UTC" }) : null;
  const suffix = dates ? ";VALUE=DATE" : zone === "UTC" ? "" : `;TZID=${zone}`;
  const local = (d: Date) => suffix ? stamp(wallClock(d, zone)).slice(0, -1) : stamp(d);
  const start = dates ? dates.start.replaceAll("-", "") : local(e.startsAt);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.id}@meet-date-party`,
    `SEQUENCE:${e.sequence ?? 0}`,
    `DTSTAMP:${stamp(e.updatedAt)}`,
    `DTSTART${suffix}:${start}`,
    `DTEND${suffix}:${dates ? dates.end.replaceAll("-", "") : local(end)}`,
    ...(e.recurrence ? e.skipped ?? [] : []).map(day => `EXDATE${suffix}:${day.replaceAll("-", "")}${start.slice(8)}`),
    `SUMMARY:${icsEscape(e.title)}`,
    e.description ? `DESCRIPTION:${icsEscape(e.description.slice(0, 2000))}` : "",
    e.location ? `LOCATION:${icsEscape(e.location)}` : "",
    e.url ? `URL:${e.url}` : "",
    e.recurrence ? `RRULE:${e.recurrence.replace(/^RRULE:/, "")}` : "",
    `STATUS:${e.status === "CANCELED" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",

  ].filter(Boolean);
  return lines;
}

/** Subscribed calendars: a name for the calendar app and how often it should fetch the feed again. */
export type CalendarMeta = { name?: string; description?: string; refreshHours?: number };

export function buildCalendar(events: IcsEvent[], meta: CalendarMeta = {}) {
  const refresh = meta.refreshHours ? `PT${Math.max(1, Math.round(meta.refreshHours))}H` : "";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meet-Date-Party//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    meta.name ? `X-WR-CALNAME:${icsEscape(meta.name)}` : "",
    meta.description ? `X-WR-CALDESC:${icsEscape(meta.description)}` : "",
    refresh ? `REFRESH-INTERVAL;VALUE=DURATION:${refresh}` : "",
    refresh ? `X-PUBLISHED-TTL:${refresh}` : "",
    ...events.flatMap(entry),
    "END:VCALENDAR",
  ].filter(Boolean);
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function buildIcs(e: IcsEvent) {
  return buildCalendar([e]);
}
