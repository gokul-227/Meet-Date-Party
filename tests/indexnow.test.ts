import { afterEach, describe, expect, it, vi } from "vitest";
import { submitIndexNow } from "@/lib/indexnow";

describe("IndexNow", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("skips without a key", async () => {
    vi.stubEnv("INDEXNOW_KEY", "");
    expect((await submitIndexNow(["https://x.test/a"])).skipped).toBeTruthy();
  });
  it("batches same-host URLs and reports status", async () => {
    vi.stubEnv("INDEXNOW_KEY", "0123456789abcdef0123456789abcdef");
    vi.stubEnv("APP_URL", "https://meet-date-party.com");
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const urls = Array.from({ length: 10_001 }, (_, i) => `https://meet-date-party.com/events/e${i}`);
    const res = await submitIndexNow([...urls, "https://other.test/x"], { fetchImpl: fetchImpl as never });
    expect(res.submitted).toBe(10_001);
    expect(res.batches.map((b) => b.size)).toEqual([10_000, 1]);
    const body = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.host).toBe("meet-date-party.com");
    expect(body.keyLocation).toBe("https://meet-date-party.com/0123456789abcdef0123456789abcdef.txt");
  });
});
