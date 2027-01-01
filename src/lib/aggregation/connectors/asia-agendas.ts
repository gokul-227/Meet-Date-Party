// Official open event lists in Seoul and Tokyo. Terms read on the publishers' pages 2027-01-01
// (docs/data-sources/DATA_SOURCE_REGISTER.md). Images, phone numbers and contact names are never stored.
import { z } from "zod";
import type { EventCategory } from "@/lib/discovery/taxonomy";
import { parseCsv } from "@/lib/discovery/event-table";
import { classifyEvent } from "../classify";
import { contentHash } from "../hash";
import { fetchJson, politeFetch } from "../http";
import { cleanRichText, cleanText, httpOrEmpty } from "../text";
import { SourceFetchError, type Connector, type NormalizedEvent } from "../types";
import { zonedToUtc } from "./ical-parser";
import { withoutContacts } from "./world-agendas";

const DAY = 86_400_000;
const base = { entity: "EVENT" as const, commercialUse: "ALLOWED" as const, cityConfigKey: "citySlug" };

type Draft = {
  externalId: string; title: string; description: string; categories: string[]; category?: EventCategory; start: Date; end: Date | null; timezone: string;
  venueName: string; address: string; lat: number | null; lng: number | null; isFree: boolean; ticketUrl: string; url: string; citySlug: string; allDay: boolean;
};
function toEvent(d: Draft): NormalizedEvent | null {
  const title = cleanText(d.title, 300);
  if (!d.externalId || !title || Number.isNaN(+d.start)) return null;
  const description = withoutContacts(cleanRichText(d.description, 8000)).replace(/ {2,}/g, " ").trim();
  const cls = classifyEvent({ title, categories: d.categories, description });
  return {
    kind: "EVENT", externalId: d.externalId.slice(0, 200), title, description, category: cls.isAdult ? cls.category : (d.category ?? cls.category), genres: [],
    tags: [...new Set([...cls.tags, ...d.categories.map((c) => cleanText(c, 60).toLowerCase()), ...(d.allDay ? ["all-day"] : [])])].filter(Boolean).slice(0, 30),
    startsAt: d.start, endsAt: d.end && d.end > d.start ? d.end : null, timezone: d.timezone,
    venueName: cleanText(d.venueName, 300), address: cleanText(d.address, 400), lat: d.lat, lng: d.lng, priceMinCents: null, priceMaxCents: null,
    isFree: d.isFree, ticketUrl: httpOrEmpty(d.ticketUrl), externalUrl: httpOrEmpty(d.url), imageUrl: "", recurrence: "", isAdult: cls.isAdult, citySlug: d.citySlug,
  };
}
const ymd = (v: string | undefined) => {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec((v ?? "").trim());
  return m ? ([+m[1]!, +m[2]!, +m[3]!] as const) : null;
};

// ---------- Seoul ----------

const SEOUL = "Asia/Seoul";
/** CODENAME values of the Seoul culture portal. Festivals are "축제-<theme>". */
const SEOUL_CATEGORY: Record<string, EventCategory> = {
  "교육/체험": "workshop", 국악: "concert", "독주/독창회": "concert", 무용: "theatre", "뮤지컬/오페라": "theatre", 연극: "theatre", 영화: "film",
  "전시/미술": "art", 콘서트: "concert", 클래식: "concert",
};
export type SeoulRow = Record<string, string | undefined>;

/** Seoul rows carry no id field; the culture portal's cultcode in the page link is stable. */
export const seoulId = (r: SeoulRow) =>
  /[?&]cultcode=(\d+)/.exec(r.HMPG_ADDR ?? "")?.[1] ?? `h:${contentHash([r.TITLE, r.STRTDATE, r.PLACE]).slice(0, 24)}`;

export function normalizeSeoul(r: SeoulRow, citySlug: string, now = new Date(), maxSpanDays = 366): NormalizedEvent | null {
  const first = ymd(r.STRTDATE), last = ymd(r.END_DATE) ?? first;
  if (!first || !last) return null;
  // PRO_TIME is free text: only a leading clock time on a one-day event is used as its start.
  const t = /^\s*(\d{1,2}):(\d{2})/.exec(r.PRO_TIME ?? "");
  const oneDay = first.join("-") === last.join("-");
  const timed = !!t && oneDay && +t[1]! < 24 && +t[2]! < 60;
  const start = zonedToUtc(first[0], first[1], first[2], timed ? +t![1]! : 0, timed ? +t![2]! : 0, 0, SEOUL);
  const end = timed ? null : zonedToUtc(last[0], last[1], last[2], 23, 59, 0, SEOUL);
  if (+(end ?? start) < +now || (end && +end - +start > maxSpanDays * DAY)) return null;
  const code = cleanText(r.CODENAME, 40);
  let lat = Number(r.LAT), lng = Number(r.LOT);
  if (lat > 90 && Math.abs(lng) <= 90) [lat, lng] = [lng, lat]; // older rows swap the two columns
  const geo = Number.isFinite(lat) && Number.isFinite(lng) && lat > 30 && lat < 45 && lng > 120 && lng < 135;
  const fee = cleanText(r.USE_FEE, 300), who = cleanText(r.USE_TRGT, 200), when = cleanText(r.PRO_TIME, 200);
  return toEvent({
    externalId: seoulId(r), title: r.TITLE ?? "",
    description: [r.PROGRAM, r.ETC_DESC, r.PLAYER ? `출연: ${r.PLAYER}` : "", when ? `시간: ${when}` : "", who ? `대상: ${who}` : "", fee ? `요금: ${fee}` : ""].filter(Boolean).join("\n"),
    categories: [code, cleanText(r.THEMECODE, 40)].filter((c) => c && c !== "기타"),
    category: SEOUL_CATEGORY[code] ?? (code.startsWith("축제") ? "cultural-festival" : undefined), start, end, timezone: SEOUL,
    venueName: r.PLACE ?? "", address: [cleanText(r.PLACE, 200), cleanText(r.GUNAME, 40), "서울"].filter(Boolean).join(", "),
    lat: geo ? lat : null, lng: geo ? lng : null, isFree: cleanText(r.IS_FREE, 10) === "무료", ticketUrl: r.ORG_LINK ?? "", url: r.HMPG_ADDR ?? "", citySlug,
    allDay: !timed,
  });
}

const seoulConfig = z.object({
  citySlug: z.string().min(1).max(120).default("seoul-kr"),
  /** Rows per request (the API allows at most 1,000). */
  pageSize: z.number().int().min(5).max(1000).default(1000),
  /** The list holds ~20,000 events, newest first: a run reads at most this many. */
  maxRecords: z.number().int().min(5).max(10000).default(4000),
  maxSpanDays: z.number().int().min(1).max(3660).default(366),
});

export const seoulCulture: Connector = {
  ...base, id: "seoul-culture", name: "Seoul cultural events (Seoul Open Data Plaza)", needsApiKey: true, configSchema: seoulConfig,
  defaultConfig: { citySlug: "seoul-kr", pageSize: 1000, maxRecords: 4000, maxSpanDays: 366 },
  description: "Concerts, theatre, dance, exhibitions, film and festivals across Seoul, from the city's culture portal. Needs a free Seoul Open Data key.",
  license: "Korea Open Government License Type 1 (KOGL)", licenseUrl: "https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do",
  attribution: "서울특별시 문화행사 정보 (Seoul Metropolitan Government, data.seoul.go.kr), 공공누리 제1유형",
  async *fetch(ctx) {
    const cfg = seoulConfig.parse(ctx.config);
    if (!ctx.apiKey || !/^[A-Za-z0-9]+$/.test(ctx.apiKey)) throw new SourceFetchError("Seoul Open Data: no valid key stored.");
    const now = new Date();
    for (let from = 1; from <= cfg.maxRecords; from += cfg.pageSize) {
      const to = Math.min(from + cfg.pageSize - 1, cfg.maxRecords);
      // The key sits in the path, so the label (not the URL) names the source in errors.
      const data = await fetchJson<{ culturalEventInfo?: { list_total_count?: number; row?: unknown; RESULT?: { CODE?: string } }; RESULT?: { CODE?: string } }>(
        `http://openapi.seoul.go.kr:8088/${ctx.apiKey}/json/culturalEventInfo/${from}/${to}/`,
        { minIntervalMs: 1000, signal: ctx.signal, label: "Seoul Open Data", maxBytes: 16 * 1024 * 1024 },
      );
      const body = data.culturalEventInfo;
      if (!body) {
        if (data.RESULT?.CODE === "INFO-200") return; // no more rows
        throw new SourceFetchError(`Seoul Open Data: ${data.RESULT?.CODE ?? "unexpected answer"}`);
      }
      const rows = Array.isArray(body.row) ? (body.row as SeoulRow[]) : [];
      if (rows.length) yield rows;
      // Newest listings come first: once a whole page has ended, older pages hold only past events.
      const upcoming = rows.some((r) => { const e = ymd(r.END_DATE); return !!e && +zonedToUtc(e[0], e[1], e[2], 23, 59, 0, SEOUL) >= +now; });
      if (rows.length < to - from + 1 || !upcoming || to >= (body.list_total_count ?? 0)) return;
    }
  },
  normalize: (raw, ctx) => normalizeSeoul(raw as SeoulRow, ctx.city?.slug ?? String(ctx.config.citySlug), new Date(), Number(ctx.config.maxSpanDays ?? 366)),
};

// ---------- Tokyo Big Sight ----------

const TOKYO = "Asia/Tokyo";
const BIG_SIGHT = { name: "東京ビッグサイト (Tokyo Big Sight)", address: "3-11-1 Ariake, Koto-ku, Tokyo", lat: 35.6298, lng: 139.7942 };
/** Last-day closing marks of the schedule: ● 30 minutes, ▲ one hour, ■ two hours before the usual time. */
const EARLY_CLOSE: Record<string, number> = { "●": 30, "▲": 60, "■": 120 };
export type BigSightRow = Record<string, string>;

/** The CSV is Shift_JIS; a UTF-8 file (with or without BOM) is read as such. */
export function decodeJapaneseCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
}

const COLS = { title: "展示会名", start: "会期(開始)", end: "会期(終了)", hall: "利用施設", hours: "開催時間", audience: "来場対象者", fee: "入場料について", about: "内容", url: "URL" };
export function bigSightRows(csv: string): BigSightRow[] {
  const [head, ...rows] = parseCsv(csv);
  const at = (name: string) => head?.findIndex((h) => h.trim() === name || h.trim().startsWith(name)) ?? -1;
  const idx = Object.fromEntries(Object.entries(COLS).map(([k, name]) => [k, at(name)]));
  const mark = head?.findIndex((h) => h.startsWith("最終日の終了時刻")) ?? -1;
  if (Object.values(idx).some((i) => i < 0)) throw new SourceFetchError("Tokyo Big Sight events: the columns changed.");
  return rows
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => ({ ...Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, (r[i] ?? "").trim()])), mark: (r[mark] ?? "").trim() }));
}

export function normalizeBigSight(r: BigSightRow, citySlug: string, now = new Date()): NormalizedEvent | null {
  const first = ymd(r.start), last = ymd(r.end) ?? first;
  if (!first || !last) return null;
  const h = /(\d{1,2}):(\d{2})\s*[-~〜－]\s*(\d{1,2}):(\d{2})/.exec(r.hours ?? "");
  const start = zonedToUtc(first[0], first[1], first[2], h ? +h[1]! : 0, h ? +h[2]! : 0, 0, TOKYO);
  const close = h ? +h[3]! * 60 + +h[4]! - (EARLY_CLOSE[r.mark ?? ""] ?? 0) : 23 * 60 + 59;
  const end = zonedToUtc(last[0], last[1], last[2], Math.floor(close / 60), close % 60, 0, TOKYO);
  if (+end < +now) return null;
  const gymEx = /GYM-EX/i.test(r.hall ?? "");
  const trade = /商談/.test(r.audience ?? ""), open = /一般/.test(r.audience ?? "");
  const fee = cleanText(r.fee, 200);
  return toEvent({
    externalId: `${first.join("-")}:${contentHash([cleanText(r.title, 300)]).slice(0, 20)}`, title: r.title ?? "",
    description: [r.about, r.hall ? `会場: ${r.hall}` : "", cleanText(r.hours, 60) ? `開催時間: ${cleanText(r.hours, 60)}` : "", r.audience ? `来場対象者: ${r.audience}` : "", fee ? `入場料: ${fee}` : ""]
      .filter(Boolean).join("\n"),
    categories: [trade ? "trade show" : "", open ? "open to the public" : ""].filter(Boolean), category: trade ? "business" : undefined,
    start, end, timezone: TOKYO,
    venueName: gymEx ? "有明GYM-EX (Ariake GYM-EX)" : BIG_SIGHT.name, address: gymEx ? "Ariake, Koto-ku, Tokyo" : BIG_SIGHT.address,
    lat: gymEx ? null : BIG_SIGHT.lat, lng: gymEx ? null : BIG_SIGHT.lng, isFree: /^無料/.test(fee), ticketUrl: "", url: r.url ?? "", citySlug, allDay: !h,
  });
}

const bigSightConfig = z.object({ citySlug: z.string().min(1).max(120).default("tokyo-jp") });
const BIG_SIGHT_CSV = "https://www.opendata.metro.tokyo.lg.jp/tokyobigsight/tokyobigsighteventinformation.csv";
let bigSightCache: { etag: string; rows: BigSightRow[] } | null = null;

export const tokyoBigSight: Connector = {
  ...base, id: "tokyo-big-sight", name: "Tokyo Big Sight exhibitions and fairs (Tokyo open data)", needsApiKey: false, configSchema: bigSightConfig,
  defaultConfig: { citySlug: "tokyo-jp" },
  description: "Trade fairs, expos and public shows at Tokyo Big Sight, from the Tokyo Metropolitan Government open data catalogue.",
  license: "CC BY 4.0", licenseUrl: "https://catalog.data.metro.tokyo.lg.jp/dataset/t001001d0000000001",
  attribution: "株式会社東京ビッグサイト「東京ビッグサイトのイベント情報」(東京都オープンデータカタログサイト), CC BY 4.0",
  async *fetch(ctx) {
    const res = await politeFetch(BIG_SIGHT_CSV, {
      minIntervalMs: 2000, signal: ctx.signal, label: "Tokyo Big Sight events", acceptNotModified: true,
      headers: { Accept: "text/csv", ...(bigSightCache ? { "If-None-Match": bigSightCache.etag } : {}) },
    });
    let rows: BigSightRow[];
    if (res.status === 304 && bigSightCache) rows = bigSightCache.rows;
    else {
      if (Number(res.headers.get("content-length") ?? 0) > 2 * 1024 * 1024) throw new SourceFetchError("Tokyo Big Sight events: file larger than 2 MB.");
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > 2 * 1024 * 1024) throw new SourceFetchError("Tokyo Big Sight events: file larger than 2 MB.");
      rows = bigSightRows(decodeJapaneseCsv(bytes));
      const etag = res.headers.get("etag");
      bigSightCache = etag ? { etag, rows } : null;
    }
    if (!rows.length) throw new SourceFetchError("Tokyo Big Sight events: no rows in the file.");
    for (let i = 0; i < rows.length; i += 200) yield rows.slice(i, i + 200);
  },
  normalize: (raw, ctx) => normalizeBigSight(raw as BigSightRow, ctx.city?.slug ?? String(ctx.config.citySlug)),
};
