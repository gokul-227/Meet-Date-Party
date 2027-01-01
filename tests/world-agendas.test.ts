import { describe, expect, it } from "vitest";
import {
  MAX_SHOWS, csvRows, flatXml, hkRows, normalizeHk, normalizeMontreal, normalizeToronto, normalizeTw, parseHkDates, slots, streamObjects, torontoRows, twRows, withoutContacts,
} from "@/lib/aggregation/connectors/world-agendas";
import { ODS_PRESETS, normalizeOdsRecord } from "@/lib/aggregation/connectors/opendatasoft";
import { wdWorldRows } from "@/lib/aggregation/connectors/wikidata-places";
import { SEED_SOURCES, getConnector } from "@/lib/aggregation/registry";

const NOW = new Date("2027-01-01T12:00:00Z");
const starts = (raw: string) => parseHkDates(raw).map((s) => s.start.toISOString().slice(0, 16));

describe("Hong Kong programme dates", () => {
  it("reads the printed forms in local time", () => {
    expect(starts("16/01/2027(Sat) 19:30,\n17/01/2027(Sun) 14:30")).toEqual(["2027-01-16T11:30", "2027-01-17T06:30"]);
    expect(starts("09/01/2027 (Sat) 11:30, 14:30")).toEqual(["2027-01-09T03:30", "2027-01-09T06:30"]);
    expect(starts("22-23/01/2027 (Fri-Sat) 19:30")).toEqual(["2027-01-22T11:30", "2027-01-23T11:30"]);
    expect(starts("30/05, 11/07, 24/10/2026 (Sat) 14:30").sort()).toEqual(["2026-05-30T06:30", "2026-07-11T06:30", "2026-10-24T06:30"]);
    expect(starts("14-17, 19-24/01/2027 (Thu-Sun, Tue-Sun) 20:00")).toHaveLength(10);
  });
  it("keeps a period as one run and never guesses other forms", () => {
    expect(parseHkDates("12/01/2027 (Tue) - 31/01/2027 (Sun)  \n09:00-20:00")).toEqual([{ start: new Date("2027-01-12T01:00:00Z"), end: new Date("2027-01-31T12:00:00Z") }]);
    for (const odd of ["5 Jan - 29 Jun 2027 (Every Tue) 1430-1630", "To be announced", "14:30", "32/13/2027 10:00"]) expect(parseHkDates(odd), odd).toEqual([]);
  });
  it("joins events and venues", () => {
    const events = flatXml('<events><event id="7"><titlee><![CDATA[Bubble Show]]></titlee><predateE><![CDATA[16/01/2027(Sat) 19:30]]></predateE><venueid><![CDATA[9]]></venueid><pricee><![CDATA[Free admission]]></pricee><urle><![CDATA[https://www.lcsd.gov.hk/x]]></urle></event></events>', "event");
    const venues = flatXml('<venues><venue id="9"><venuee><![CDATA[Town Hall]]></venuee><latitude><![CDATA[22.5]]></latitude><longitude><![CDATA[114.1]]></longitude></venue></venues>', "venue");
    expect(normalizeHk(hkRows(events, venues, NOW)[0]!, "hong-kong-hk")).toMatchObject({ title: "Bubble Show", venueName: "Town Hall", lat: 22.5, isFree: true, citySlug: "hong-kong-hk", startsAt: new Date("2027-01-16T11:30:00Z") });
    expect(hkRows(events, venues, new Date("2027-02-01"))).toEqual([]);
  });
});

describe("repeated shows", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => ({ start: new Date(Date.UTC(2026, 11, 25 + i, 10)), end: null }));
  it("lists single upcoming dates and turns a long list into one stable run", () => {
    expect(slots(days(10), NOW)).toHaveLength(2);
    const run = slots(days(MAX_SHOWS + 20), NOW);
    expect(run).toEqual(slots(days(MAX_SHOWS + 20), new Date("2027-01-05T00:00:00Z")));
    expect(run).toMatchObject([{ key: "run", start: "2026-12-25T10:00:00.000Z" }]);
    expect(slots(days(3), NOW)).toEqual([]);
  });
});

describe("Taiwan", () => {
  const show = { time: "2027/01/02 19:30:00", endTime: "2027/01/02 22:00:00", locationName: "Hall", location: "Taipei", latitude: "25.03", longitude: "121.5", price: "" };
  it("places events by coordinates and drops those without", () => {
    const rows = twRows([{ UID: "a", title: "Concert", category: "1", showInfo: [show, { ...show, latitude: null, longitude: null, locationName: "Elsewhere" }], descriptionFilterHtml: "Call 0929-123-288 or a.b@example.com" }], NOW);
    expect(rows).toHaveLength(2);
    const [ok, none] = rows.map(normalizeTw);
    expect(ok).toMatchObject({ category: "concert", lat: 25.03, startsAt: new Date("2027-01-02T11:30:00Z"), timezone: "Asia/Taipei", description: "Call or" });
    expect(ok!.citySlug).toBeUndefined();
    expect(none).toBeNull();
  });
  it("leaves dates and prices alone when removing contacts", () => {
    expect(withoutContacts("Open 2027/01/02 - 2027/02/03, 1200 seats, $300")).toBe("Open 2027/01/02 - 2027/02/03, 1200 seats, $300");
  });
});

describe("Toronto", () => {
  async function* chunks(s: string, n: number) { for (let i = 0; i < s.length; i += n) yield s.slice(i, i + n); }
  const read = async (s: string, n: number, max?: number) => { const out: unknown[] = []; for await (const o of streamObjects(chunks(s, n), max)) out.push(o); return out; };
  it("streams records whatever the chunk size", async () => {
    const list = [{ a: 'br{ace" \\', b: [{ c: "}]" }] }, { a: 2 }];
    for (const n of [1, 3, 7, 1000]) expect(await read(JSON.stringify({ value: list }), n)).toEqual(list);
    await expect(read('{"value":[{"a":1', 4)).rejects.toThrow(/middle of a record/);
    await expect(read('{"value":[{"a":"' + "x".repeat(100), 4, 50)).rejects.toThrow(/too large/);
  });
  it("maps dates, place and price", () => {
    const item = { submission_id: "s", event_name: "Street party", event_category: ["Music"], event_status: "Approved", free_event: "Yes", event_dates: [{ date: +NOW + 86_400_000 }, { date: +NOW - 86_400_000 }], event_locations: [{ location_name: "Square", location_address: "1 Queen St", location_gps: '[{"gps_lat":43.6,"gps_lng":-79.4}]' }] };
    const rows = torontoRows(item, NOW);
    expect(rows).toHaveLength(1);
    expect(normalizeToronto(rows[0]!, "toronto-ca")).toMatchObject({ title: "Street party", venueName: "Square", lat: 43.6, isFree: true, endsAt: null });
    expect(torontoRows({ ...item, event_status: "Pending" }, NOW)).toEqual([]);
  });
});

describe("Montréal", () => {
  const head = "titre,url_fiche,description,date_debut,date_fin,type_evenement,cout,titre_adresse,adresse_principale,code_postal,lat,long";
  const row = (type: string, from: string, to: string) => csvRows(`\uFEFF${head}\nConcert,https://montreal.ca/evenements/concert-1,"Un, deux",${from},${to},${type},Gratuit,nan,nan,nan,45.5,-73.5\n`)[0]!;
  it("reads rows and leaves out council meetings, past and season-long activities", () => {
    expect(normalizeMontreal(row("Musique", "2027-01-05", "2027-01-05"), "montreal-ca", NOW)).toMatchObject({ externalId: "concert-1:2027-01-05", description: "Un, deux", venueName: "", isFree: true, startsAt: new Date("2027-01-05T05:00:00Z") });
    expect(normalizeMontreal(row("Conseil et comité", "2027-01-05", "2027-01-05"), "montreal-ca", NOW)).toBeNull();
    expect(normalizeMontreal(row("Jeux", "2026-09-01", "2027-06-25"), "montreal-ca", NOW)).toBeNull();
    expect(normalizeMontreal(row("Exposition", "2026-09-01", "2027-06-25"), "montreal-ca", NOW)).not.toBeNull();
    expect(normalizeMontreal(row("Musique", "2026-12-01", "2026-12-02"), "montreal-ca", NOW)).toBeNull();
    expect(() => csvRows("a,b\n1,2")).toThrow(/columns changed/);
  });
});

describe("Wikidata worldwide", () => {
  const row = (q: string, start: string, cls: string, coord = "Point(1 2)") => ({ item: { value: `http://www.wikidata.org/entity/${q}` }, start: { value: start }, clsLabel: { value: cls }, coord: { value: coord } });
  it("keeps one-place events with a real day", () => {
    const rows = wdWorldRows([
      row("Q1", "2027-05-23T00:00:00Z", "academic conference"), row("Q1", "2027-05-23T00:00:00Z", "conference edition"),
      row("Q2", "2027-01-01T00:00:00Z", "concert"), row("Q3", "2027-03-01T00:00:00Z", "sports season"),
      row("Q4", "2027-03-01T00:00:00Z", "festival"), row("Q4", "2027-03-01T00:00:00Z", "festival", "Point(3 4)"),
    ]);
    expect(rows.map((r) => r.item!.value.split("/").pop())).toEqual(["Q1"]);
  });
});

describe("registry", () => {
  it("has a valid, licensed config for every new source", () => {
    for (const key of ["wikidata-world", "hongkong-lcsd", "taiwan-culture", "toronto-festivals", "montreal-events", "ods-brisbane", "ods-openagenda-elsewhere"]) {
      const s = SEED_SOURCES.find((x) => x.key === key)!, c = getConnector(s.connector)!;
      expect(c.configSchema.safeParse({ ...c.defaultConfig, ...s.config }).success, key).toBe(true);
      expect(s.licence?.license || c.license, key).not.toBe("");
      expect(s.enabled, key).toBe(false);
    }
  });
  it("places the nationwide export by coordinates in the local timezone", () => {
    const cfg = { ...ODS_PRESETS["ods-nantes"]!.config, ...ODS_PRESETS["ods-openagenda-elsewhere"]!.config };
    const e = normalizeOdsRecord({ uid: "1", title_fr: "Bal", firstdate_begin: "2027-02-01T19:00:00+00:00", location_coordinates: { lat: 45.18, lon: 5.72 } }, cfg);
    expect(e).toMatchObject({ lat: 45.18 });
    expect(e!.citySlug).toBeUndefined();
    expect(e!.timezone).toBeUndefined();
  });
});
