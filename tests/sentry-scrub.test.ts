import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/node";
import { beforeSend, scrubString } from "../src/lib/sentry-scrub";

describe("sentry scrubbing", () => {
  it("removes emails, tokens and secret query params", () => {
    const out = scrubString("user a.b@example.com sent Bearer abc.def-123 to /login?code=123456&x=1 sk_live_ABCdef123");
    expect(out).not.toMatch(/example\.com|abc\.def|123456|sk_live/);
    expect(out).toContain("x=1");
  });

  it("drops user, cookies and body and filters secret headers", () => {
    const ev = beforeSend({
      type: undefined,
      user: { email: "a@b.co" },
      message: "fail for a@b.co",
      request: { url: "https://x/y?token=t", cookies: { s: "1" }, data: "pw", headers: { authorization: "Bearer x", "user-agent": "ua" } },
      exception: { values: [{ type: "Error", value: "jwt eyJa.eyJb.sig" }] },
    } as ErrorEvent)!;
    expect(ev.user).toBeUndefined();
    expect(ev.request?.cookies).toBeUndefined();
    expect(ev.request?.data).toBeUndefined();
    expect(ev.request?.headers?.authorization).toBe("[filtered]");
    expect(ev.request?.headers?.["user-agent"]).toBe("ua");
    expect(ev.request?.url).toBe("https://x/y?token=[filtered]");
    expect(ev.message).toBe("fail for [email]");
    expect(ev.exception?.values?.[0].value).toBe("jwt [token]");
  });
  it("drops message bodies and exact locations", () => {
    expect(scrubString("near 60.16985, 24.93838 now")).toBe("near [geo] now");
    expect(scrubString("lat=60.169856&x=1")).toContain("lat=[geo]");
    const e = beforeSend({ extra: { body: "hi there", lat: 60.1, nested: { location: "Kamppi" }, count: 3 } } as unknown as ErrorEvent);
    expect(e?.extra).toEqual({ body: "[filtered]", lat: "[filtered]", nested: { location: "[filtered]" }, count: 3 });
  });
});
