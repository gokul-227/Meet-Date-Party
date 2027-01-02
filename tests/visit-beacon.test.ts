// A signed-out visit never posts the member-only feature_used event (which the server would refuse with 401).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { trackVisit } from "@/lib/analytics/client";

let posted: string[] = [];
const store = new Map<string, string>();
const answer = (me: unknown) =>
  vi.fn(async (url: string) => {
    if (url === "/api/me") return new Response(JSON.stringify(me), { status: 200 });
    posted.push(url);
    return new Response(null, { status: 204 });
  });

beforeEach(() => {
  posted = [];
  store.clear();
  vi.stubGlobal("navigator", { doNotTrack: "0" });
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal("location", { search: "" });
});
afterEach(() => vi.unstubAllGlobals());

it("sends only the anonymous visit when nobody is signed in", async () => {
  vi.stubGlobal("fetch", answer(null));
  await trackVisit("/events/live-jazz", "", "example.test");
  expect(posted).toEqual(["/api/analytics/visit"]);
});

it("adds feature_used once for a member", async () => {
  vi.stubGlobal("fetch", answer({ id: "u1" }));
  await trackVisit("/events/live-jazz", "", "example.test");
  await trackVisit("/events/other", "", "example.test");
  expect(posted).toEqual(["/api/analytics/visit", "/api/analytics/events"]);
});
