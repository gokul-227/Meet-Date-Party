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
