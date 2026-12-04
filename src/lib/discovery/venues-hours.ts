// Small evaluator for the common subset of OpenStreetMap `opening_hours` syntax.
// Supported: "24/7"; rules separated by ";" (later rules override the days they name); day selectors such as
// "Mo-Fr", "Sa,Su", "Mo,We-Fr"; time spans "09:00-17:00", several separated by ","; overnight spans
// ("22:00-04:00" or "22:00-28:00"); "off"/"closed"; rules without days (apply to every day); "PH off" is ignored.
// Anything else (months, week numbers, sunrise, comments, "||" fallbacks...) makes the whole value unparseable:
// the parser returns null and the UI shows "Hours unknown".
import { zonedParts } from "./events-dates";

export const DAY_KEYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export type Span = [number, number]; // minutes from local midnight; end may exceed 1440 (overnight)
export type Week = Span[][]; // 7 entries, Monday first

function parseDays(sel: string): number[] | null {
  const out = new Set<number>();
  for (const part of sel.split(",")) {
    const m = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(part.trim());
    if (!m) return null;
    const a = DAY_KEYS.indexOf(m[1] as (typeof DAY_KEYS)[number]);
    const b = m[2] ? DAY_KEYS.indexOf(m[2] as (typeof DAY_KEYS)[number]) : a;
    for (let i = a; ; i = (i + 1) % 7) {
      out.add(i);
      if (i === b) break;
    }
  }
  return [...out];
}

function parseTimes(sel: string): Span[] | null {
  const spans: Span[] = [];
  for (const part of sel.split(",")) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part.trim());
    if (!m) return null;
    const s = +m[1] * 60 + +m[2];
    let e = +m[3] * 60 + +m[4];
    if (+m[1] > 24 || +m[2] > 59 || +m[3] > 48 || +m[4] > 59 || s > 1440) return null;
    if (e <= s) e += 1440; // overnight
    if (e - s > 1440) return null;
    spans.push([s, e]);
  }
  return spans;
}

/** Parse to a weekly schedule, or null when unsupported. Empty string -> null. */
export function parseOpeningHours(raw: string | null | undefined): Week | null {
  const v = (raw ?? "").trim();
  if (!v || v.length > 500) return null;
  if (v === "24/7") return DAY_KEYS.map(() => [[0, 1440]]);
  const week: Week = DAY_KEYS.map(() => []);
  let any = false;
  // "Mo-Fr 09:00-17:00, Sa 10:00-14:00": a comma after a time that starts a new day selector is an additional rule.
  const normalized = v.replace(/(\d|off|closed),\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, "$1;");
  for (const ruleRaw of normalized.split(";")) {
    const rule = ruleRaw.trim();
    if (!rule) continue;
    if (/^PH\s+(off|closed)$/i.test(rule)) continue; // public holidays: unknown calendar, ignored
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)(?:\s*,\s*(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)?\s*(.*)$/.exec(rule);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1].replace(/\s+/g, "")) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return null;
    const rest = m[2].trim();
    let spans: Span[];
    if (/^(off|closed)$/i.test(rest)) spans = [];
    else if (rest === "24/7" || rest === "00:00-24:00") spans = [[0, 1440]];
    else {
      const t = parseTimes(rest.replace(/\s+/g, ""));
      if (!t) return null;
      spans = t;
    }
    for (const d of days) week[d] = spans.map((s) => [...s] as Span);
    any = true;
  }
  return any ? week : null;
}

/** Open at local weekday `dow` (0=Mon) and minute `min`? Considers overnight spans from the previous day. */
export function isOpenWeek(week: Week, dow: number, min: number) {
  if (week[dow].some(([s, e]) => min >= s && min < e)) return true;
  const prev = week[(dow + 6) % 7];
  return prev.some(([, e]) => e > 1440 && min + 1440 < e);
}

/** true/false when parseable, null for "Hours unknown". */
export function isOpenAt(raw: string | null | undefined, at: Date, timezone: string): boolean | null {
  const week = parseOpeningHours(raw);
  if (!week) return null;
  const p = zonedParts(at, timezone);
  return isOpenWeek(week, p.dow, p.h * 60 + p.min);
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Display rows: [{ day: "Monday", text: "09:00–17:00" | "Closed" | "Open 24 hours" }], or null. */
export function describeWeek(raw: string | null | undefined) {
  const week = parseOpeningHours(raw);
  if (!week) return null;
  return week.map((spans, i) => ({
    day: DAY_NAMES[i],
    text: !spans.length ? "Closed" : spans.some(([s, e]) => s === 0 && e === 1440) ? "Open 24 hours" : spans.map(([s, e]) => `${hhmm(s)}–${hhmm(e)}`).join(", "),
  }));
}
