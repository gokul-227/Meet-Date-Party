import { describe, it, expect } from "vitest";
import { canViewEvent, canRsvp, canManage, submissionStatus, editNeedsReview, decideRsvp, approvalStatus, pickPromotions, validRrule, describeRrule, repeatChoices, ticketCode, normalizeTicketCode, type AccessEvent } from "@/lib/discovery/events-rules";
import { presetRange, monthRange, encodeDateCursor, decodeDateCursor, decodeOffset, zonedParts } from "@/lib/discovery/events-dates";
import { buildIcs, foldLine } from "@/lib/discovery/events-ics";
import { randomBytes } from "node:crypto";

const ev = (o: Partial<AccessEvent> = {}): AccessEvent => ({ visibility: "PUBLIC", status: "PUBLISHED", isAdult: false, createdById: "owner", ...o });
const u = (id: string, role = "SUBSCRIBER") => ({ id, role });

describe("private event access", () => {
  it("public published events are visible to everyone, including signed-out viewers", () => {
    expect(canViewEvent(ev(), null).ok).toBe(true);
  });
  it("private and unlisted events need invite, RSVP, token, ownership or admin", () => {
    for (const visibility of ["PRIVATE", "UNLISTED"] as const) {
      const e = ev({ visibility });
      expect(canViewEvent(e, null).ok).toBe(false);
      expect(canViewEvent(e, u("x")).ok).toBe(false);
      expect(canViewEvent(e, u("x"), { invited: true }).ok).toBe(true);
      expect(canViewEvent(e, u("x"), { hasRsvp: true }).ok).toBe(true);
      expect(canViewEvent(e, null, { tokenOk: true }).ok).toBe(true);
      expect(canViewEvent(e, u("owner")).ok).toBe(true);
      expect(canViewEvent(e, u("adm", "ADMIN")).ok).toBe(true);
      expect(canViewEvent({ ...e, organizerOwnerId: "org" }, u("org")).ok).toBe(true);
    }
  });
  it("blocks hide events and RSVP", () => {
    expect(canViewEvent(ev(), u("x"), { blocked: true }).ok).toBe(false);
    expect(canRsvp(ev(), u("x"), { blocked: true })).toBe(false);
  });
  it("pending/rejected events are visible only to managers", () => {
    expect(canViewEvent(ev({ status: "PENDING_REVIEW" }), u("x")).ok).toBe(false);
    expect(canViewEvent(ev({ status: "PENDING_REVIEW" }), u("owner")).ok).toBe(true);
    expect(canViewEvent(ev({ status: "CANCELED" }), null).ok).toBe(true);
    expect(canRsvp(ev({ status: "CANCELED" }), u("x"))).toBe(false);
  });
  it("18+ events require sign-in and opt-in", () => {
    const e = ev({ isAdult: true });
    expect(canViewEvent(e, null, { adultOptIn: true })).toEqual({ ok: false, reason: "adult-gate" });
    expect(canViewEvent(e, u("x"))).toEqual({ ok: false, reason: "adult-gate" });
    expect(canViewEvent(e, u("x"), { adultOptIn: true }).ok).toBe(true);
    expect(canRsvp(e, null)).toBe(false);
  });
  it("manager check", () => {
    expect(canManage({ createdById: "a" }, u("b"))).toBe(false);
    expect(canManage({ createdById: null }, null)).toBe(false);
  });
});

describe("submission status", () => {
  it("publishes normal events and queues adult or public private-party events", () => {
    expect(submissionStatus({ isAdult: false, category: "techno", visibility: "PUBLIC" }, false)).toBe("PUBLISHED");
    expect(submissionStatus({ isAdult: true, category: "techno", visibility: "PRIVATE" }, false)).toBe("PENDING_REVIEW");
    expect(submissionStatus({ isAdult: false, category: "private-party", visibility: "PUBLIC" }, false)).toBe("PENDING_REVIEW");
    expect(submissionStatus({ isAdult: false, category: "private-party", visibility: "PRIVATE" }, false)).toBe("PUBLISHED");
    expect(submissionStatus({ isAdult: true, category: "private-party", visibility: "PUBLIC" }, true)).toBe("PUBLISHED");
  });
});

describe("RSVP capacity, approval and waitlist", () => {
  const base = { capacity: 2, goingOthers: 0, requireApproval: false, waitlist: true, isManager: false };
  it("goes when seats are free and waitlists when full", () => {
    expect(decideRsvp({ ...base, want: "GOING" })).toEqual({ status: "GOING" });
    expect(decideRsvp({ ...base, want: "GOING", goingOthers: 2 })).toEqual({ status: "WAITLIST" });
    expect(decideRsvp({ ...base, want: "GOING", goingOthers: 2, waitlist: false })).toEqual({ error: "This event is full." });
    expect(decideRsvp({ ...base, want: "GOING", capacity: null, goingOthers: 999 })).toEqual({ status: "GOING" });
  });
  it("interested never takes a seat; going stays going", () => {
    expect(decideRsvp({ ...base, want: "INTERESTED", goingOthers: 2 })).toEqual({ status: "INTERESTED" });
    expect(decideRsvp({ ...base, want: "GOING", current: "GOING", goingOthers: 5 })).toEqual({ status: "GOING" });
  });
  it("approval-required events queue requests", () => {
    expect(decideRsvp({ ...base, want: "GOING", requireApproval: true })).toEqual({ status: "PENDING_APPROVAL" });
    expect(decideRsvp({ ...base, want: "GOING", requireApproval: true, isManager: true })).toEqual({ status: "GOING" });
    expect(decideRsvp({ ...base, want: "GOING", current: "DECLINED" })).toHaveProperty("error");
    expect(approvalStatus(2, 1, true)).toBe("GOING");
    expect(approvalStatus(2, 2, true)).toBe("WAITLIST");
    expect(approvalStatus(2, 2, false)).toBeNull();
  });
  it("promotes the oldest waitlisted RSVPs into freed seats", () => {
    const w = [
      { id: "c", createdAt: new Date(3) },
      { id: "a", createdAt: new Date(1) },
      { id: "b", createdAt: new Date(2) },
    ];
    expect(pickPromotions(3, 2, w).map((x) => x.id)).toEqual(["a"]);
    expect(pickPromotions(5, 2, w).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(pickPromotions(2, 2, w)).toEqual([]);
    expect(pickPromotions(null, 9, w).length).toBe(3);
  });
});

describe("date presets", () => {
  const tz = "Europe/Berlin";
  const wed = new Date("2026-12-09T11:00:00Z"); // Wednesday 12:00 Berlin
  it("today ends at local midnight", () => {
    expect(presetRange("today", wed, tz).to!.toISOString()).toBe("2026-12-09T23:00:00.000Z");
  });
  it("tonight is 17:00 to 06:00 local", () => {
    const r = presetRange("tonight", wed, tz);
    expect(r.from.toISOString()).toBe("2026-12-09T16:00:00.000Z");
    expect(r.to!.toISOString()).toBe("2026-12-10T05:00:00.000Z");
    const late = presetRange("tonight", new Date("2026-12-10T01:00:00Z"), tz); // 02:00 local
    expect(late.to!.toISOString()).toBe("2026-12-10T05:00:00.000Z");
  });
  it("weekend is Friday 17:00 through Sunday 23:59 local, starting now when inside it", () => {
    const r = presetRange("weekend", wed, tz);
    expect(r.from.toISOString()).toBe("2026-12-11T16:00:00.000Z");
    expect(r.to!.toISOString()).toBe("2026-12-13T23:00:00.000Z");
    const sat = new Date("2026-12-12T20:00:00Z");
    const s = presetRange("weekend", sat, tz);
    expect(s.from).toEqual(sat);
    expect(s.to!.toISOString()).toBe("2026-12-13T23:00:00.000Z");
  });
  it("this-week ends at the end of Sunday", () => {
    expect(presetRange("this-week", wed, tz).to!.toISOString()).toBe("2026-12-13T23:00:00.000Z");
  });
  it("custom range uses inclusive local days and upcoming has no end", () => {
    const r = presetRange("custom", wed, tz, { from: "2026-12-20", to: "2026-12-21" });
    expect(r.from.toISOString()).toBe("2026-12-19T23:00:00.000Z");
    expect(r.to!.toISOString()).toBe("2026-12-21T23:00:00.000Z");
    expect(presetRange("upcoming", wed, tz).to).toBeNull();
  });
  it("handles DST and month ranges", () => {
    expect(zonedParts(new Date("2026-07-01T10:00:00Z"), tz).h).toBe(12);
    const m = monthRange("2026-03", wed, tz);
    expect(m.from.toISOString()).toBe("2026-02-28T23:00:00.000Z");
    expect(m.to.toISOString()).toBe("2026-03-31T22:00:00.000Z");
  });
  it("cursors round-trip and reject garbage", () => {
    const d = new Date("2026-12-09T11:00:00Z");
    expect(decodeDateCursor(encodeDateCursor(d, "abc"))).toEqual({ startsAt: d, id: "abc" });
    expect(decodeDateCursor("!!!")).toBeNull();
    expect(decodeOffset("o40")).toBe(40);
    expect(decodeOffset("x")).toBe(0);
  });
});

describe("recurrence, tickets and ics", () => {
  it("validates and describes RRULEs", () => {
    expect(validRrule("FREQ=WEEKLY;BYDAY=FR")).toBe(true);
    expect(validRrule("FREQ=HOURLY")).toBe(false);
    expect(validRrule("FREQ=WEEKLY;FOO=1")).toBe(false);
    expect(describeRrule("FREQ=MONTHLY;BYDAY=-1SA")).toBe("Every month on the last Saturday");
    expect(describeRrule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5")).toBe("Every 2 weeks on Monday, Wednesday, 5 times");
  });
  it("generates and normalizes ticket codes", () => {
    const c = ticketCode((n) => randomBytes(n));
    expect(c).toMatch(/^MDP-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normalizeTicketCode(c.toLowerCase().replace(/-/g, " "))).toBe(c);
    expect(normalizeTicketCode("short")).toBeNull();
  });
  it("builds a valid iCalendar file", () => {
    const ics = buildIcs({ id: "e1", title: "Techno; night, live", description: "Line 1\nLine 2", startsAt: new Date("2026-12-12T22:00:00Z"), endsAt: null, location: "Club", url: "https://x.test/events/e1", recurrence: "FREQ=WEEKLY;BYDAY=SA", status: "PUBLISHED", updatedAt: new Date("2026-12-01T00:00:00Z") });
    expect(ics).toContain("DTSTART:20261212T220000Z\r\n");
    expect(ics).toContain("DTEND:20261213T010000Z\r\n");
    expect(ics).toContain("SUMMARY:Techno\\; night\\, live");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=SA");
    expect(foldLine("A".repeat(160)).split("\r\n ").map((l) => l.length)).toEqual([75, 74, 11]);
  });
});

describe("repeat choices in the event form", () => {
  it("follow the chosen start day", () => {
    const labels = repeatChoices("2026-12-18T20:00").map(([, l]) => l); // a Friday, the third one
    expect(labels).toEqual(["Every day", "Every week on Friday", "Every 2 weeks on Friday", "Every month on the third Friday", "Every year"]);
  });
  it("use the last weekday for a fifth one and stay valid without a date", () => {
    expect(repeatChoices("2026-12-31T20:00")[3][0]).toBe("FREQ=MONTHLY;BYDAY=-1TH");
    for (const [rule, label] of [...repeatChoices(""), ...repeatChoices("2026-12-31T20:00")]) {
      expect(validRrule(rule)).toBe(true);
      expect(label).toBeTruthy();
    }
  });
});

describe("editNeedsReview (OD-4)", () => {
  const ev = { isAdult: false, category: "social", visibility: "PUBLIC" as const, title: "Brunch", description: "Hi", imageUrl: null, venueId: null, venueName: "Garden", status: "PUBLISHED" as const };
  it("sends content edits of a published public event back to review only when every event is reviewed", () => {
    expect(editNeedsReview(ev, { ...ev, title: "Something else" }, false, true)).toBe(true);
    expect(editNeedsReview(ev, { ...ev, description: "Changed" }, false, true)).toBe(true);
    expect(editNeedsReview(ev, { ...ev, imageUrl: "https://example.test/x.jpg" }, false, true)).toBe(true);
    expect(editNeedsReview(ev, { ...ev, venueName: "Elsewhere" }, false, true)).toBe(true);
    expect(editNeedsReview(ev, { ...ev, title: "Something else" }, false, false)).toBe(false);
    expect(editNeedsReview(ev, { ...ev, description: "" }, false, true)).toBe(true);
    expect(editNeedsReview({ ...ev, description: null }, { ...ev, description: "" }, false, true)).toBe(false);
  });
  it("never for staff, unpublished or invitation-only events, or edits that leave reviewed fields alone", () => {
    expect(editNeedsReview(ev, { ...ev, title: "X" }, true, true)).toBe(false);
    expect(editNeedsReview({ ...ev, status: "PENDING_REVIEW" }, { ...ev, title: "X" }, false, true)).toBe(false);
    expect(editNeedsReview({ ...ev, visibility: "PRIVATE" }, { ...ev, visibility: "PRIVATE", title: "X" }, false, true)).toBe(false);
    expect(editNeedsReview(ev, { ...ev }, false, true)).toBe(false);
  });
  it("keeps the earlier rule: becoming adult-only or public needs review", () => {
    expect(editNeedsReview(ev, { ...ev, isAdult: true }, false, false)).toBe(true);
    expect(editNeedsReview({ ...ev, visibility: "PRIVATE" }, ev, false, true)).toBe(true);
    expect(editNeedsReview({ ...ev, visibility: "PRIVATE" }, ev, false, false)).toBe(false);
  });
});

it("keeps local start time and skips only the selected Sunday across DST", async () => {
  const { occursOn } = await import("@/lib/discovery/occurrences");
  const series = { recurrence: "FREQ=WEEKLY;COUNT=3", startsAt: new Date("2027-03-21T18:00:00Z"), timezone: "Europe/Berlin" };
  expect(occursOn(series, "2027-03-28")).toBe(true);
  expect(occursOn(series, "2027-03-29")).toBe(false);
  expect(occursOn(series, "2027-04-04")).toBe(true);
  expect(occursOn(series, "2027-04-11")).toBe(false);
  const ics = buildIcs({ ...series, id: "series", title: "Series", description: "", endsAt: null, location: "", url: "",
    status: "PUBLISHED", updatedAt: series.startsAt, skipped: ["2027-03-28"] });
  expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20270321T190000");
  expect(ics.match(/EXDATE.*/g)).toEqual(["EXDATE;TZID=Europe/Berlin:20270328T190000"]);
});
