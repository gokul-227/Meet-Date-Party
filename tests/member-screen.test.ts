import { afterEach, expect, it, vi } from "vitest";
import { trackMemberScreen } from "../src/lib/analytics/client";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reserves the first event screen impression for the signed-in visit", () => {
  const request = vi.fn().mockResolvedValue(undefined);
  const flags = new Map<string, string>();
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("sessionStorage", { getItem: flags.get.bind(flags), setItem: flags.set.bind(flags) });

  trackMemberScreen("/events/example", false);
  expect(request).not.toHaveBeenCalled();
  expect(flags.size).toBe(0);
  trackMemberScreen("/events/example", true);
  trackMemberScreen("/events/another", true);
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/analytics/events", expect.objectContaining({ credentials: "same-origin" }));
});
