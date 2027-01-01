import * as rruleModule from "rrule";
import { safeTimezone, zonedParts, zonedToUtc } from "./events-dates";
import { validRrule } from "./events-rules";

// The web build gets rrule's ES module (named exports); Node (the job worker, run by tsx) gets its CommonJS file,
// whose exports sit under `default`. A named import crashes the worker at start.
type Rrule = typeof rruleModule;
const { RRule } = "RRule" in rruleModule ? rruleModule : (rruleModule as unknown as { default: Rrule }).default;

// Use UTC fields as wall-clock coordinates for recurrence arithmetic.
export function wallClock(date: Date, zone: string) {
  const { y, m, d, h, min } = zonedParts(date, zone);
  return new Date(Date.UTC(y, m - 1, d, h, min, date.getUTCSeconds()));
}

export function occursOn(e: { recurrence: string; timezone: string; startsAt: Date }, day: string) {
  if (!e.recurrence || !validRrule(e.recurrence) || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const zone = safeTimezone(e.timezone);
  const start = wallClock(e.startsAt, zone);
  const candidate = new Date(day + start.toISOString().slice(10));
  if (!Number.isFinite(+candidate) || !candidate.toISOString().startsWith(day) || candidate < start) return false;
  const instant = zonedToUtc(candidate.getUTCFullYear(), candidate.getUTCMonth() + 1, candidate.getUTCDate(),
    start.getUTCHours(), start.getUTCMinutes(), zone);
  instant.setUTCSeconds(start.getUTCSeconds());
  if (+wallClock(instant, zone) !== +candidate) return false;
  if (+candidate === +start) return true;
  try {
    const options = RRule.parseString(e.recurrence.replace(/^RRULE:/, ""));
    if (options.interval != null && (!Number.isSafeInteger(options.interval) || options.interval < 1 || options.interval > 10000)) return false;
    if (options.until && e.recurrence.endsWith("Z")) options.until = wallClock(options.until, zone);
    const rule = new RRule({ ...options, dtstart: start }, true);
    return rule.between(candidate, candidate, true).length === 1;
  } catch {
    return false;
  }
}
