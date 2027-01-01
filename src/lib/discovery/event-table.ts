// Reads a table of events (CSV from a spreadsheet, or rows pasted from one) for /events/import.
import { validZone, zonedToUtc } from "@/lib/aggregation/connectors/ical-parser";
import { EVENT_CATEGORY_SLUGS } from "./taxonomy";

export type TableRow = {
  title: string; startsAt: Date | null; endsAt: Date | null; venueName: string; address: string; category: string;
  price: string; ticketUrl: string; description: string;
};

/** RFC 4180 cells, with comma, semicolon or tab between them (whichever the header line uses most). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const head = src.slice(0, src.indexOf("\n") + 1 || undefined);
  const sep = [",", ";", "\t"].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === sep) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}

const ALIASES: Record<keyof Omit<TableRow, "startsAt" | "endsAt"> | "start" | "end" | "date" | "time" | "endTime", string[]> = {
  title: ["title", "name", "event", "event name", "titel", "titre", "titulo"],
  start: ["start", "starts", "starts at", "start date", "start time", "begin", "beginn"],
  end: ["end", "ends", "ends at", "end date", "ende"],
  date: ["date", "day", "datum", "fecha"],
  time: ["time", "uhrzeit", "hora", "heure"],
  endTime: ["end time", "until"],
  venueName: ["place", "venue", "location", "ort", "lieu", "lugar"],
  address: ["address", "adresse", "direccion"],
  category: ["category", "type", "kategorie"],
  price: ["price", "preis", "prix", "precio", "cost"],
  ticketUrl: ["ticket link", "tickets", "ticket url", "link", "url", "website"],
  description: ["description", "details", "beschreibung", "text"],
};

/** "2027-02-14 20:00", "14.02.2027 20:00", "14/02/2027 8:30 pm". A date that could be read two ways is refused. */
export function parseWhen(value: string, tz: string): Date | null {
  const v = value.trim().replace(/\s+/g, " ");
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(v)) {
    const d = new Date(v);
    return Number.isNaN(+d) ? null : d;
  }
  const m = /^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})([./-])(\d{1,2})\5(\d{4}))(?:[T ,]+(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?)?$/i.exec(v);
  if (!m) return null;
  const y = +(m[1] ?? m[7]);
  let mo = +(m[2] ?? m[6]), d = +(m[3] ?? m[4]);
  if (m[5] === "/") {
    if (mo > 12 && d <= 12) [mo, d] = [d, mo]; // 02/14/2027 can only be month first
    else if (mo <= 12 && d <= 12 && mo !== d) return null;
  }
  let h = +(m[8] ?? 0);
  const ap = m[10]?.toLowerCase();
  if (ap && (h < 1 || h > 12)) return null;
  if (ap) h = (h % 12) + (ap === "pm" ? 12 : 0);
  const mi = +(m[9] ?? 0);
  if (h > 23 || mi > 59 || new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d || mo < 1 || mo > 12) return null;
  return zonedToUtc(y, mo, d, h, mi, 0, validZone(tz) ? tz : "UTC");
}

export function tableRows(text: string, tz: string): TableRow[] {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const names = head.map((h) => h.toLowerCase().replace(/[_-]+/g, " ").trim());
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, list]) => [k, names.findIndex((n) => list.includes(n))])) as Record<keyof typeof ALIASES, number>;
  if (col.title < 0 || (col.start < 0 && col.date < 0)) throw new Error("The first line needs the column names. At least: title, start.");
  return rows.map((r) => {
    const at = (k: keyof typeof ALIASES) => (col[k] < 0 ? "" : (r[col[k]] ?? ""));
    const day = at("date");
    const start = parseWhen(at("start") && !day ? at("start") : `${day} ${at("time") || at("start")}`, tz);
    const endText = at("end") || (at("endTime") && day ? `${day} ${at("endTime")}` : "");
    let end = endText ? parseWhen(/^\d{1,2}[:.]\d{2}/.test(endText) && day ? `${day} ${endText}` : endText, tz) : null;
    if (start && end && day && end <= start) end = new Date(+end + 86_400_000); // 22:00 until 03:00
    const cat = at("category").toLowerCase().trim().replace(/[\s_]+/g, "-");
    return {
      title: at("title"), startsAt: start, endsAt: end, venueName: at("venueName"), address: at("address"),
      category: (EVENT_CATEGORY_SLUGS as readonly string[]).includes(cat) ? cat : "", price: at("price"), ticketUrl: at("ticketUrl"), description: at("description"),
    };
  });
}

/** "Free", "0", "12", "12,50 €", "10-15 EUR" -> cents. Unknown text means "price not given". */
export function parsePrice(text: string): { isFree: boolean; priceMinCents: number | null; priceMaxCents: number | null } {
  const v = text.trim().toLowerCase();
  if (/^(free|gratis|kostenlos|gratuit|0([.,]0+)?\s*(€|eur)?)$/.test(v)) return { isFree: true, priceMinCents: null, priceMaxCents: null };
  const nums = [...v.matchAll(/\d+(?:[.,]\d{1,2})?/g)].map((m) => Math.round(Number(m[0].replace(",", ".")) * 100)).slice(0, 2).sort((a, b) => a - b);
  if (!nums.length || nums.some((n) => n > 100_000_000)) return { isFree: false, priceMinCents: null, priceMaxCents: null };
  return { isFree: false, priceMinCents: nums[0], priceMaxCents: nums[1] ?? null };
}
