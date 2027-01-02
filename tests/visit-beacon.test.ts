// A signed-out visit never posts the member-only feature_used event (which the server would refuse with 401).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { trackMemberScreen } from "@/lib/analytics/client";

let posted: string[] = [];
const store = new Map<string, string>();

beforeEach(() => {
  posted = [];
  store.clear();
  vi.stubGlobal("navigator", { doNotTrack: "0" });
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    posted.push(url);
    return new Response(null, { status: 204 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

it("sends nothing about member screens when nobody is signed in", () => {
  trackMemberScreen("/events/live-jazz", false);
  expect(posted).toEqual([]);
});

it("counts a feature once for a member", () => {
  trackMemberScreen("/events/live-jazz", true);
  trackMemberScreen("/events/other", true);
  expect(posted).toEqual(["/api/analytics/events"]);
});
