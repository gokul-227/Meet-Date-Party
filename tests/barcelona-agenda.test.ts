import { afterEach, expect, it, vi } from "vitest";
import { barcelonaAgenda } from "@/lib/aggregation/connectors/barcelona-agenda";

afterEach(() => vi.unstubAllGlobals());
const read = async (body: string) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: 200, headers: { "content-type": "application/json" } })));
  const pages: unknown[][] = [];
  const ctx = { config: barcelonaAgenda.defaultConfig, city: null } as unknown as Parameters<typeof barcelonaAgenda.fetch>[0];
  for await (const page of barcelonaAgenda.fetch(ctx)) pages.push(page as unknown[]);
  return pages;
};

it("reads the agenda in small pages instead of holding the whole file", async () => {
  const pages = await read(JSON.stringify(Array.from({ length: 450 }, (_, i) => ({ register_id: i, name: `Concert {${i}}`, body: 'a "quoted" ] text' }))));
  expect(pages.map((p) => p.length)).toEqual([200, 200, 50]);
  expect(pages[2]![49]).toMatchObject({ register_id: 449, name: "Concert {449}" });
});

it("reports an answer without a list as a failed import", async () => {
  await expect(read('{"error":"maintenance"}')).rejects.toThrow("not a list");
});
