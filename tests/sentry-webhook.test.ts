import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createDeduper, formatSentryAlert, verifySentrySignature } from "../src/lib/sentry-webhook";

const sign = (raw: string, secret: string) => createHmac("sha256", secret).update(raw).digest("hex");

describe("sentry webhook signature", () => {
  const raw = '{"action":"triggered"}';
  it("accepts a valid signature", () => expect(verifySentrySignature(raw, sign(raw, "s3cret"), "s3cret")).toBe(true));
  it("rejects an invalid or missing signature", () => {
    expect(verifySentrySignature(raw, sign(raw, "other"), "s3cret")).toBe(false);
    expect(verifySentrySignature(raw + " ", sign(raw, "s3cret"), "s3cret")).toBe(false);
    expect(verifySentrySignature(raw, null, "s3cret")).toBe(false);
  });
  it("rejects everything when the secret is not set", () => {
    expect(verifySentrySignature(raw, sign(raw, ""), undefined)).toBe(false);
    expect(verifySentrySignature(raw, sign(raw, ""), "")).toBe(false);
  });
});

describe("sentry webhook formatting", () => {
  it("formats an event alert without PII", () => {
    const a = formatSentryAlert("event_alert", {
      action: "triggered",
      data: {
        triggered_rule: "New errors",
        event: {
          title: "TypeError for ana@example.com", culprit: "app/page", level: "fatal", environment: "production", release: "abc123",
          issue_id: "42", web_url: "https://meet-date-party.sentry.io/issues/42/", user: { email: "ana@example.com", ip_address: "1.2.3.4" },
          request: { data: { body: "secret message" } },
        },
      },
    })!;
    expect(a.text).toBe(":skull: Sentry alert: TypeError for [email]");
    expect(a.fields).toMatchObject({ rule: "New errors", culprit: "app/page", environment: "production", release: "abc123", issue: "https://meet-date-party.sentry.io/issues/42/" });
    expect(JSON.stringify(a)).not.toMatch(/ana@|1\.2\.3\.4|secret message/);
    expect(a.key).toBe("issue:42");
  });
  it("formats issue created/resolved with the event count and ignores other actions", () => {
    const issue = { id: "7", title: "Boom", culprit: "x", level: "warning", count: "12", web_url: "https://de.sentry.io/issues/7/" };
    const c = formatSentryAlert("issue", { action: "created", data: { issue } })!;
    expect(c.text).toBe(":warning: Sentry issue created: Boom");
    expect(c.fields.events).toBe("12");
    expect(formatSentryAlert("issue", { action: "resolved", data: { issue } })!.text).toContain(":white_check_mark:");
    expect(formatSentryAlert("issue", { action: "assigned", data: { issue } })).toBeNull();
  });
  it("formats metric alerts and installations, ignores unknown resources, drops non-Sentry links", () => {
    const m = formatSentryAlert("metric_alert", { action: "critical", data: { description_title: "Error rate high", web_url: "https://evil.example/x", metric_alert: { alert_rule: { id: 3, name: "r" } } } })!;
    expect(m.text).toBe(":red_circle: Sentry metric alert critical: Error rate high");
    expect(m.fields.link).toBeUndefined();
    expect(formatSentryAlert("installation", { action: "created", data: {} })!.text).toContain("installation created");
    expect(formatSentryAlert("comment", { action: "created" })).toBeNull();
  });
});

describe("sentry webhook dedupe", () => {
  it("posts the same key once per 10 minutes and stays bounded", () => {
    const admit = createDeduper(600_000, 3);
    expect(admit("a", 0)).toBe(true);
    expect(admit("a", 599_999)).toBe(false);
    expect(admit("a", 600_000)).toBe(true);
    for (const k of ["b", "c", "d", "e"]) expect(admit(k, 700_000)).toBe(true);
  });
});
