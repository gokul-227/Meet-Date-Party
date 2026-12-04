// Small, dependency-free RFC 5545 parser: line unfolding, property parameters (TZID, VALUE=DATE), text
// unescaping, DATE and DATE-TIME (UTC "Z", TZID-local and floating), DURATION, and RRULE kept as text.

export type IcalEvent = {
  uid: string;
  recurrenceId: string;
  summary: string;
  description: string;
  location: string;
  url: string;
  categories: string[];
  status: string;
  start: Date;
  end: Date | null;
  allDay: boolean;
  tzid: string;
  rrule: string;
  geo: { lat: number; lng: number } | null;
};
type Prop = { name: string; params: Record<string, string>; value: string };

export function unfold(text: string): string[] {
  return text.replace(/\r\n|\r/g, "\n").replace(/\n[ \t]/g, "").split("\n").filter((l) => l.length > 0);
}

export function parseLine(line: string): Prop | null {
  // name *(";" param) ":" value — colons inside quoted param values must not split.
  let i = 0, inQ = false;
  for (; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === ":" && !inQ) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts = head.match(/(?:[^;"]|"[^"]*")+/g) ?? [];
  const name = (parts.shift() ?? "").toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name, params, value };
}

export const unescapeText = (v: string) => v.replace(/\\([\;,nN])/g, (_m, c: string) => (c === "n" || c === "N" ? "\n" : c));

/** Converts a wall-clock time in an IANA zone to UTC (two-pass offset correction handles DST edges). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const offset = (t: number) => {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  let t = guess - offset(guess);
  t = guess - offset(t);
  return new Date(t);
}

export function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Parses DATE (YYYYMMDD) or DATE-TIME (YYYYMMDDTHHMMSS[Z]). Floating and unknown-TZID times use fallbackTz. */
export function parseIcalDate(value: string, params: Record<string, string>, fallbackTz: string): { date: Date; allDay: boolean; tzid: string } | null {
  const v = value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const allDay = params.VALUE === "DATE" || h === undefined;
  if (z) return { date: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0))), allDay: false, tzid: "UTC" };
  const tz = params.TZID && validZone(params.TZID) ? params.TZID : fallbackTz;
  const date = zonedToUtc(+y, +mo, +d, allDay ? 0 : +h, allDay ? 0 : +mi, allDay ? 0 : +(s ?? 0), tz);
  return Number.isNaN(date.getTime()) ? null : { date, allDay, tzid: tz };
}

/** ISO 8601 duration as used by RFC 5545 (e.g. PT2H30M, P1D, P1W) in milliseconds. */
export function parseDuration(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const [, sign, w, d, h, mi, s] = m;
  const ms = (((+(w ?? 0) * 7 + +(d ?? 0)) * 24 + +(h ?? 0)) * 60 + +(mi ?? 0)) * 60_000 + +(s ?? 0) * 1000;
  return sign === "-" ? -ms : ms;
}

export function parseIcal(text: string, fallbackTz = "UTC"): { events: IcalEvent[]; errors: string[]; calendarTz: string } {
  const lines = unfold(text);
  const events: IcalEvent[] = [];
  const errors: string[] = [];
  let calendarTz = fallbackTz;
  let cur: Prop[] | null = null;
  let depth = 0; // nested components inside VEVENT (VALARM) are skipped
  for (const line of lines) {
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === "X-WR-TIMEZONE" && !cur && validZone(p.value.trim())) calendarTz = p.value.trim();
    if (p.name === "BEGIN") {
      if (p.value.toUpperCase() === "VEVENT" && !cur) cur = [];
      else if (cur) depth++;
      continue;
    }
    if (p.name === "END") {
      if (cur && depth > 0) depth--;
      else if (cur && p.value.toUpperCase() === "VEVENT") {
        const ev = buildEvent(cur, calendarTz);
        if (typeof ev === "string") errors.push(ev);
        else events.push(ev);
        cur = null;
      }
      continue;
    }
    if (cur && depth === 0) cur.push(p);
  }
  return { events, errors, calendarTz };
}

function buildEvent(props: Prop[], tz: string): IcalEvent | string {
  const get = (n: string) => props.find((p) => p.name === n);
  const uid = get("UID")?.value.trim() ?? "";
  const ds = get("DTSTART");
  if (!ds) return `VEVENT ${uid || "(no UID)"}: missing DTSTART`;
  const start = parseIcalDate(ds.value, ds.params, tz);
  if (!start) return `VEVENT ${uid || "(no UID)"}: unparseable DTSTART`;
  const de = get("DTEND");
  let end = de ? parseIcalDate(de.value, de.params, tz)?.date ?? null : null;
  const dur = get("DURATION");
  if (!end && dur) {
    const ms = parseDuration(dur.value);
    if (ms !== null) end = new Date(start.date.getTime() + ms);
  }
  const rid = get("RECURRENCE-ID");
  const geo = get("GEO")?.value.split(";").map(Number);
  return {
    uid,
    recurrenceId: rid ? rid.value.trim() : "",
    summary: unescapeText(get("SUMMARY")?.value ?? "").trim(),
    description: unescapeText(get("DESCRIPTION")?.value ?? ""),
    location: unescapeText(get("LOCATION")?.value ?? "").trim(),
    url: (get("URL")?.value ?? "").trim(),
    categories: props.filter((p) => p.name === "CATEGORIES").flatMap((p) => p.value.split(/(?<!\\),/).map((c) => unescapeText(c).trim())).filter(Boolean),
    status: (get("STATUS")?.value ?? "").trim().toUpperCase(),
    start: start.date,
    end,
    allDay: start.allDay,
    tzid: start.tzid,
    rrule: (get("RRULE")?.value ?? "").trim(),
    geo: geo && geo.length === 2 && geo.every(Number.isFinite) && Math.abs(geo[0]) <= 90 && Math.abs(geo[1]) <= 180 ? { lat: geo[0], lng: geo[1] } : null,
  };
}
