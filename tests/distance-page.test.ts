import { expect, it } from "vitest";
import { distancePage } from "@/lib/discovery/distance-page";

it("keeps distance ties stable when an earlier listing is inserted", () => {
  const points = ["d", "b", "c", "a"].map(id => ({ id, startsAt: new Date(0) }));
  const distances = new Map(points.map(p => [p.id, 0.4]));
  const first = distancePage(points, distances, 2);
  expect(first.ids).toEqual(["a", "b"]);
  distances.set("new", 0.1);
  const next = distancePage([{ id: "new", startsAt: new Date(0) }, ...points.reverse()], distances, 2, first.nextCursor!);
  expect(next).toEqual({ ids: ["c", "d"], nextCursor: null });
  expect(distancePage(points, distances, 2, "o2")).toEqual(next);
});

it("visits every tied candidate once in a dense result", () => {
  const points = Array.from({ length: 1000 }, (_, i) => ({ id: String(i), startsAt: new Date(0) }));
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = distancePage(points, new Map(), 24, cursor);
    ids.push(...page.ids);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && ids.length <= points.length);
  expect(ids.length).toBe(1000);
  expect(new Set(ids).size).toBe(1000);
});
