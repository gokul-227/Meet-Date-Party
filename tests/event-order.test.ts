import { expect, it } from "vitest";
import { rankedEvents, serviceWords } from "@/lib/event-order";

it.each(["Seniorentreff", "Stadtbibliothek", "Bürgeramt", "Beratung", "Library", "Senior centre", "Advice", "Civic services"])("recognises %s", title => {
  expect(serviceWords.some(word => title.toLowerCase().includes(word))).toBe(true);
});

it("resumes within a tier before moving to the next", async () => {
  const rows = [1,2,3].map(id => ({ id: String(id), startsAt: new Date(id) }));
  const first = await rankedEvents(1, undefined, async (_, __, tier) => tier ? [] : rows.slice(0,2));
  const next = await rankedEvents(2, first.nextCursor!, async (_, __, tier) => tier === 0 ? [rows[1]] : tier === 1 ? [rows[2]] : []);
  expect(next.items).toEqual(rows.slice(1));
  expect(next.nextCursor).toBeNull();
});

it("shows a repeated listing once and still fills the page", async () => {
  const at = new Date("2027-01-05T10:00:00Z");
  const all = ["a", "b", "c", "d"].map((id) => ({ id, startsAt: at, title: id < "d" ? "Three Kings show" : "Jazz night", venueName: "Hall", cityId: "x" }));
  const after = (filter: unknown) => /"gt":"([a-d])"/.exec(JSON.stringify(filter))?.[1] ?? "";
  const page = await rankedEvents(2, undefined, async (filter, take, tier) => (tier ? [] : all.filter((r) => r.id > after(filter)).slice(0, take)));
  expect(page.items.map((r) => r.id)).toEqual(["a", "d"]);
  expect(page.nextCursor).toBeNull();
});

it("puts events that opened days ago behind what starts today or later", async () => {
  const filters: string[] = [];
  await rankedEvents(1, undefined, async (filter) => (filters.push(JSON.stringify(filter)), []), new Date("2027-01-10T15:00:00Z"));
  expect(filters.slice(0, 3).every((f) => f.includes('"startsAt":{"gte":"2027-01-09T00:00:00.000Z"}'))).toBe(true);
  expect(filters[3]).toContain('"startsAt":{"lt":"2027-01-09T00:00:00.000Z"}');
});
