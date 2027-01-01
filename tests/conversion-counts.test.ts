import { afterEach, expect, it, vi } from "vitest";
import { trackGate } from "@/lib/auth-gate/track";
import { db } from "@/lib/db";
import { captureConversion, cohorts, countHome } from "@/lib/discovery/conversion";
import { gateHandler } from "@/lib/discovery/handlers/gate";
import type { Ctx } from "@/lib/discovery/http";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("only sends fixed, unlinkable discovery completions to EU ingestion", async () => {
  const send = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", send);
  vi.stubEnv("POSTHOG_KEY", "");
  await captureConversion("completed", "going");
  vi.stubEnv("POSTHOG_KEY", "fixture");
  for (const action of ["dating", "message", "profile", "other"]) await captureConversion("completed", action);
  await captureConversion("shown", "going");
  expect(send).not.toHaveBeenCalled();
  await captureConversion("completed", "going");
  await captureConversion("completed", "going");
  const [url, options] = send.mock.calls[0];
  expect(url).toBe("https://eu.i.posthog.com/capture/");
  expect(options).toMatchObject({ credentials: "omit", redirect: "error" });
  expect(JSON.parse(options.body)).toEqual({
    api_key: "fixture", event: "event_gate_completed",
    properties: { distinct_id: expect.any(String), $process_person_profile: false, $geoip_disable: true },
  });
  expect(send.mock.calls[1][1].body).not.toBe(options.body);
});

it("requires a member to count visits and admin to read cohorts", async () => {
  await expect(gateHandler({ method: "POST", path: ["gate-events", "home"], route: "gate-events/home", user: null } as Ctx)).rejects.toMatchObject({ status: 401 });
  await expect(gateHandler({ method: "GET", path: ["gate-events", "stats"], user: { role: "SUBSCRIBER" } } as Ctx)).rejects.toMatchObject({ status: 403 });
});

it.runIf(process.env.DATABASE_URL)("counts one opted-in return across a UTC week boundary", async () => {
  const username = "cohort" + Date.now();
  const { id: userId } = await db.user.create({ data: {
    username, email: username + "@example.invalid", name: username, settings: { create: {} },
  } });
  try {
    const sunday = new Date("2099-01-04T23:59:59Z");
    const monday = new Date("2099-01-05T00:00:00Z");
    await countHome(userId, sunday);
    expect(await cohorts(sunday)).toEqual([]);
    await db.userSettings.update({ where: { userId }, data: { measureReturns: true } });
    await countHome(userId, sunday);
    await countHome(userId, sunday);
    expect(await cohorts(sunday)).toMatchObject([{ members: 1, returns: 0 }]);
    await countHome(userId, monday);
    await countHome(userId, monday);
    expect(await cohorts(sunday)).toEqual([{ week: "2098-12-29", members: 1, returns: 1, partial: true }]);
  } finally {
    await db.user.delete({ where: { id: userId } });
  }
});

it("omits credentials, referrers and paths from anonymous counts", () => {
  vi.stubGlobal("window", {});
  const send = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", send);
  trackGate("shown", "dating");
  trackGate("shown", "message");
  trackGate("shown", "rsvp", { path: "/ignored" });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ type: "shown", action: "rsvp", method: "" });
});

it("does not count automated or prerendered page loads", () => {
  vi.stubGlobal("window", {});
  const send = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("navigator", { webdriver: true });
  trackGate("prompt_shown", "prompt");
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("document", { prerendering: true, visibilityState: "visible" });
  trackGate("prompt_shown", "prompt");
  expect(send).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
