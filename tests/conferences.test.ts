import { afterEach, expect, it, vi } from "vitest";
import { conferences } from "@/lib/aggregation/connectors/conferences";
import { SEED_SOURCES } from "@/lib/aggregation/registry";
import { normalizedEventSchema } from "@/lib/aggregation/types";
import fixture from "./fixtures/aggregation-open/confs-tech.json";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { city: { findMany: lookup } } }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("imports unique in-person dates across topics and replays conditional pages under the cap", async () => {
  expect(SEED_SOURCES.find(s => s.key === conferences.id)?.enabled).toBe(false);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-01T00:00Z"));
  const cities = [
    { slug: "santa-clara-us", timezone: "America/Los_Angeles" },
    { slug: "amsterdam-nl", timezone: "Europe/Amsterdam" },
    { slug: "singapore-sg", timezone: "Asia/Singapore" },
  ];
  for (const city of cities) lookup.mockResolvedValueOnce([city]);
  lookup.mockResolvedValueOnce(cities).mockResolvedValueOnce([cities[1]]);
  const fetcher = vi.fn((url: string, opts: RequestInit) => {
    if (url.endsWith("/2028")) return new Response(null, { status: 404 });
    if (url.endsWith("/2027")) return Response.json([{ name: "general.json" }, { name: "javascript.json" }]);
    if (new Headers(opts.headers).has("If-None-Match")) return new Response(null, { status: 304 });
    return Response.json(fixture, { headers: { etag: '"version"' } });
  });
  vi.stubGlobal("fetch", fetcher);
  async function run(maxEvents: number) {
    const ctx = { sourceKey: conferences.id, config: { maxEvents }, log: vi.fn() };
    const events = [];
    for await (const page of conferences.fetch(ctx)) {
      for (const raw of page) events.push(normalizedEventSchema.parse(conferences.normalize(raw, ctx)));
    }
    return events;
  }
  const first = run(10);
  await vi.runAllTimersAsync();
  const events = await first;
  expect(events).toHaveLength(4);
  expect(events[0]?.startsAt.toISOString()).toBe("2027-02-09T08:00:00.000Z");
  expect(events[1]?.endsAt?.toISOString()).toBe("2027-03-19T22:59:00.000Z");
  expect(events[2]?.startsAt.toISOString()).toBe("2027-04-14T16:00:00.000Z");
  expect(events[2]?.category).toBe("conference");
  expect(lookup.mock.calls[0][0].where.region.code).toBe("CA");
  const second = run(1);
  await vi.runAllTimersAsync();
  expect(await second).toEqual([events[1]]);
  expect(fetcher.mock.results.at(-1)?.value.status).toBe(304);
});
