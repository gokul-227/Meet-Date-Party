// When the dating service is down the app shows "temporarily unavailable" with a retry, instead of treating the
// person as signed out (which sent them to sign-in and straight back again).
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, profileLoadFailure } from "@/components/dating/api";

vi.mock("@/lib/client", () => ({ signalAuthRequired: () => {} }));
afterEach(() => vi.unstubAllGlobals());

const failWith = async (response: Response | Error) => {
  vi.stubGlobal("fetch", vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response))));
  return api("/profile/me").then(() => null, (e: unknown) => e);
};

describe("dating profile load failures", () => {
  it("network failure and 5xx count as unavailable", async () => {
    expect(profileLoadFailure(await failWith(new TypeError("fetch failed")))).toBe("unavailable");
    expect(profileLoadFailure(await failWith(new Response("Internal Server Error", { status: 500 })))).toBe("unavailable");
    expect(profileLoadFailure(await failWith(new Response("", { status: 502 })))).toBe("unavailable");
  });
  it("401/403/404 mean no dating access", async () => {
    for (const status of [401, 403, 404]) {
      const e = await failWith(new Response(JSON.stringify({ error: "nope" }), { status, headers: { "content-type": "application/json" } }));
      expect(profileLoadFailure(e)).toBe("no-access");
    }
  });
  it("the app shows a retry state instead of redirecting to sign-in", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/components/dating/dating-app.tsx", "utf8");
    expect(src).toMatch(/if \(unavailable && !me\)[\s\S]{0,200}<LoadErrorCard error=\{unavailable\} onRetry=/);
  });
});
