// Organisers list many events themselves (/events/import): reading tables and calendars, and the address guard.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { guardedLookup, isPublicAddress, PublicFetchError, publicText, publicUrl } from "@/lib/public-fetch";
import { parseCsv, parsePrice, parseWhen, tableRows } from "@/lib/discovery/event-table";
import { rowProblem, toRows } from "@/lib/discovery/handlers/event-import";

describe("address guard", () => {
  it.each(["127.0.0.1", "10.0.0.5", "172.18.0.2", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "nonsense"])("refuses %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["8.8.8.8", "93.184.215.14", "2606:4700::1111"])("accepts %s", (ip) => expect(isPublicAddress(ip)).toBe(true));
  it.each(["http://127.0.0.1/a.ics", "http://2130706433/", "http://[::1]/", "https://user:pw@example.com/", "https://example.com:8080/", "file:///etc/passwd", "http://localhost/", "https://db.internal/x", "https://db/x", "ftp://example.com/x"])("refuses the link %s", (u) => expect(() => publicUrl(u)).toThrow(PublicFetchError));
  it("accepts what people paste", () => {
    expect(publicUrl("webcal://example.com/a.ics").href).toBe("https://example.com/a.ics");
    expect(publicUrl(" example.com/a.ics ").href).toBe("https://example.com/a.ics");
  });
  it("refuses a name when any of its addresses is private, and never opens a connection", async () => {
    let hits = 0;
    const server = http.createServer((_q, r) => { hits++; r.end("BEGIN:VCALENDAR"); }).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    expect((server.address() as AddressInfo).port).toBeGreaterThan(0);
    const mixed = (_h: string, cb: (e: null, a: { address: string; family: number }[]) => void) => cb(null, [{ address: "93.184.215.14", family: 4 }, { address: "127.0.0.1", family: 4 }]);
    await expect(publicText("http://rebind.example.com/a.ics", { resolve: mixed })).rejects.toThrow(/public website/);
    expect(hits).toBe(0);
    server.close();
  });
  it("hands the checked address to the connection", () =>
    new Promise<void>((done) => guardedLookup((_h, cb) => cb(null, [{ address: "93.184.215.14", family: 4 }]))("example.com", {}, (e, a) => { expect(e).toBeNull(); expect(a).toBe("93.184.215.14"); done(); })));
});

describe("tables", () => {
  it("reads quotes, line breaks in cells and semicolons", () => {
    expect(parseCsv('\uFEFFtitle;start\r\n"Jazz; ""late""\nnight";2027-02-14 20:00\r\n\r\n')).toEqual([["title", "start"], ['Jazz; "late"\nnight', "2027-02-14 20:00"]]);
  });
  it("reads times in the city's zone and refuses dates that mean two things", () => {
    const iso = (v: string, tz = "Europe/Athens") => parseWhen(v, tz)?.toISOString();
    expect(iso("2027-02-14 20:00")).toBe("2027-02-14T18:00:00.000Z");
    expect(iso("14.02.2027 20:00")).toBe("2027-02-14T18:00:00.000Z");
    expect(iso("02/14/2027 8:30 pm", "America/New_York")).toBe("2027-02-15T01:30:00.000Z");
    expect(iso("2027-07-14T20:00:00+02:00")).toBe("2027-07-14T18:00:00.000Z");
    for (const bad of ["03/04/2027 20:00", "2027-02-30 20:00", "2027-02-14 25:00", "13/13/2027", "soon", ""]) expect(iso(bad), bad).toBeUndefined();
  });
  it("joins date and time columns and lets a night end the next morning", () => {
    const [r] = tableRows("Event,Date,Time,End time,Venue,Type\nClub,2027-02-12,22:00,03:00,Dock 7,PARTY\n", "UTC");
    expect(r).toMatchObject({ title: "Club", venueName: "Dock 7" });
    expect(r.startsAt?.toISOString()).toBe("2027-02-12T22:00:00.000Z");
    expect(r.endsAt?.toISOString()).toBe("2027-02-13T03:00:00.000Z");
  });
  it("explains a missing header", () => expect(() => tableRows("Club,2027-02-12\n", "UTC")).toThrow(/column names/));
  it("reads prices", () => {
    expect(parsePrice("Free")).toMatchObject({ isFree: true });
    expect(parsePrice("12,50 €")).toMatchObject({ isFree: false, priceMinCents: 1250, priceMaxCents: null });
    expect(parsePrice("10-15 EUR")).toMatchObject({ priceMinCents: 1000, priceMaxCents: 1500 });
    expect(parsePrice("")).toMatchObject({ isFree: false, priceMinCents: null });
  });
});

describe("rows to check", () => {
  const now = new Date("2027-01-10T00:00:00Z");
  it("reads a calendar, leaves out past and cancelled entries", () => {
    const ev = (uid: string, start: string, extra = "") => `BEGIN:VEVENT\nUID:${uid}\nSUMMARY:${uid} night\nDTSTART:${start}\n${extra}END:VEVENT\n`;
    const r = toRows(`BEGIN:VCALENDAR\n${ev("new", "20270201T200000Z")}${ev("old", "20260101T200000Z")}${ev("off", "20270202T200000Z", "STATUS:CANCELLED\n")}END:VCALENDAR`, "UTC", "x", "social", now);
    expect(r).toMatchObject({ kind: "calendar", found: 3 });
    expect(r.rows.map((x) => [x.title, x.problem])).toEqual([["new night", ""]]);
  });
  it("says what is wrong with a row", () => {
    const r = toRows("title,start,ticket link\nOk night,2027-02-01 20:00,\nNo date,,\nPast,2026-02-01 20:00,\nBad link,2027-02-01 20:00,javascript:alert(1)\n", "UTC", "x", "social", now);
    expect(Object.fromEntries(r.rows.map((x) => [x.title, x.problem]))).toMatchObject({ "Ok night": "", "No date": expect.stringContaining("start date"), Past: expect.stringContaining("past"), "Bad link": expect.stringContaining("https://") });
    expect(rowProblem({ ...r.rows[0], title: "x" }, +now)).toContain("title");
  });
  it("recognises a web page", () => expect(() => toRows("<!doctype html><title>x</title>", "UTC", "x", "social", now)).toThrow(/web page/));
});
