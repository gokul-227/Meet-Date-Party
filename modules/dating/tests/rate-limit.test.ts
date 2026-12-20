import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimitKey } from "../src/server/app.ts";

test("members behind the web app's proxy do not share one request allowance", () => {
  const viaProxy = (headers: Record<string, string>) => rateLimitKey({ headers, ip: "127.0.0.1" });
  const a = viaProxy({ "cf-connecting-ip": "198.51.100.1" });
  const b = viaProxy({ "cf-connecting-ip": "198.51.100.2" });
  assert.notEqual(a, b);
  assert.equal(viaProxy({ "cf-connecting-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" }), a, "a client-set X-Forwarded-For cannot dodge the limit");
  assert.equal(viaProxy({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" }), "198.51.100.7");
  assert.equal(viaProxy({}), "127.0.0.1");
});
