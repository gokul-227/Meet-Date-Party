// Timezone-aware date presets and cursor helpers for event discovery. Pure functions (no DB), unit-tested.

export const DATE_PRESETS = ["upcoming", "today", "tonight", "weekend", "this-week", "custom"] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];
export type Range = { from: Date; to: Date | null };

type Parts = { y: number; m: number; d: number; h: number; min: number; dow: number }; // dow: 0=Mon..6=Sun

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function safeTimezone(tz: string | undefined | null) {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

const DOW: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Wall-clock parts of `date` in `tz`. */
export function zonedParts(date: Date, tz: string): Parts {
  const p: Record<string, string> = {};
  for (const x of fmt(safeTimezone(tz)).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, dow: DOW[p.weekday] ?? 0 };
}

/** UTC instant for a wall-clock time in `tz` (day overflow allowed, e.g. d+1). */
export function zonedToUtc(y: number, m: number, d: number, h: number, min: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess;
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(t), tz);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    const diff = asUtc - guess;
    if (diff === 0) break;
    t -= diff;
  }
  return new Date(t);
}

/**
 * Resolve a preset to a [from, to) range in the city's timezone.
 * today: now..local midnight. tonight: max(now, 17:00)..06:00 next day. weekend: Fri 17:00..Mon 06:00
 * (starting now if already inside it). this-week: now..end of Sunday. custom: from/to dates (inclusive days).
 */
export function presetRange(preset: DatePreset, now: Date, tz: string, custom?: { from?: string; to?: string }): Range {
  const z = safeTimezone(tz);
  const p = zonedParts(now, z);
  const at = (dayOffset: number, h: number, min = 0) => zonedToUtc(p.y, p.m, p.d + dayOffset, h, min, z);
  const later = (a: Date, b: Date) => (a > b ? a : b);
  switch (preset) {
    case "today":
      return { from: now, to: at(1, 0) };
    case "tonight": {
      // Before 06:00 local we are still in "last night".
      if (p.h < 6) return { from: now, to: at(0, 6) };
      return { from: later(now, at(0, 17)), to: at(1, 6) };
    }
    case "weekend": {
      // Weekend window: Friday 17:00 to Monday 00:00 (exclusive).
      const toFriday = (4 - p.dow + 7) % 7; // Fri=4
      if (p.dow >= 4 || p.dow === 0) {
        const fri = p.dow === 0 ? -2 : 4 - p.dow;
        return { from: later(now, at(fri, 17)), to: at(fri + 3, 0) };
      }
      return { from: at(toFriday, 17), to: at(toFriday + 3, 0) };
    }
    case "this-week":
      return { from: now, to: at(7 - p.dow, 0) };
    case "custom": {
      const parse = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").map(Number) : null);
      const f = parse(custom?.from),
        t = parse(custom?.to);
      const from = f ? zonedToUtc(f[0], f[1], f[2], 0, 0, z) : now;
      const to = t ? zonedToUtc(t[0], t[1], t[2] + 1, 0, 0, z) : null;
      return { from, to: to && to <= from ? new Date(from.getTime() + 86400000) : to };
    }
    default:
      // Upcoming: include events that started up to 4 hours ago (still running).
      return { from: new Date(now.getTime() - 4 * 3600000), to: null };
  }
}

export function asPreset(v: string | undefined): DatePreset {
  return (DATE_PRESETS as readonly string[]).includes(v ?? "") ? (v as DatePreset) : "upcoming";
}

/** Month range [first day, first day of next month) in tz; month = "YYYY-MM". */
export function monthRange(month: string | undefined, now: Date, tz: string): { from: Date; to: Date; month: string } {
  const z = safeTimezone(tz);
  let y: number, m: number;
  if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) [y, m] = month.split("-").map(Number);
  else {
    const p = zonedParts(now, z);
    y = p.y;
    m = p.m;
  }
  return { from: zonedToUtc(y, m, 1, 0, 0, z), to: zonedToUtc(y, m + 1, 1, 0, 0, z), month: `${y}-${String(m).padStart(2, "0")}` };
}

// Keyset cursor for date-sorted lists: base64url("<iso>|<id>"). Offset cursor for other sorts: "o<n>".
export function encodeDateCursor(startsAt: Date, id: string) {
  return Buffer.from(`${startsAt.toISOString()}|${id}`).toString("base64url");
}
export function decodeDateCursor(c: string | undefined): { startsAt: Date; id: string } | null {
  if (!c) return null;
  try {
    const [iso, id] = Buffer.from(c, "base64url").toString().split("|");
    const startsAt = new Date(iso);
    if (!id || Number.isNaN(startsAt.getTime()) || id.length > 100) return null;
    return { startsAt, id };
  } catch {
    return null;
  }
}
export const encodeOffset = (n: number) => `o${n}`;
export function decodeOffset(c: string | undefined) {
  const n = c && /^o\d{1,6}$/.test(c) ? Number(c.slice(1)) : 0;
  return Math.min(n, 5000);
}
