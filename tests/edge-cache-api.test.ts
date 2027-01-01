// F064: anonymous API answers may be shared briefly only when they are the same for everyone.
import { describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, has: () => false, getAll: () => [] }), headers: async () => new Headers() }));
vi.mock("@/lib/city-suggest", () => ({
  suggestCity: vi.fn(async () => ({ slug: "berlin-de", name: "Berlin", countryCode: "DE", timezone: "Europe/Berlin", lat: 52.5, lng: 13.4, week: 9, reason: "location" })),
  liveCities: vi.fn(async () => []),
}));
import { GET } from "@/app/api/[...path]/route";

const call = (path: string, headers: Record<string, string> = {}) =>
  GET(new Request("http://localhost/api/" + path, { headers }), { params: Promise.resolve({ path: path.split("?")[0].split("/") }) });

describe("API cache headers", () => {
  it("keeps the location-based city suggestion out of shared caches", async () => {
    const res = await call("cities/suggest?tz=Europe%2FBerlin", { "cf-ipcity": "Berlin" });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});
