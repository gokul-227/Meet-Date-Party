import { expect, it, vi } from "vitest";
import config from "../next.config";

vi.mock("@sentry/nextjs/config", () => ({ withSentryConfig: (value: unknown) => value }));

it("applies the transport policy to every path", async () => {
  const rules = await config.headers?.();
  expect(rules?.find((rule) => rule.source === "/:path*")?.headers).toContainEqual({
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  });
});
