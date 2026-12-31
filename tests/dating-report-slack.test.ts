// Dating reports reach #mdp-moderation as the report id, the category and the queue link only.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyDatingReport } from "../modules/dating/src/server/ops-slack";

const env = (extra: Record<string, string> = {}) =>
  ({ NODE_ENV: "test", SLACK_BOT_TOKEN: "xoxb-test", SLACK_CHANNEL_MODERATION: "C_MOD", ADMIN_HOST: "admin.example.test", SLACK_RETRY_BASE_MS: "1", ...extra }) as NodeJS.ProcessEnv;

afterEach(() => vi.unstubAllGlobals());

describe("dating report notice", () => {
  it("carries the id, category and queue link, never the reason", async () => {
    const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", f);
    expect(await notifyDatingReport("0b5e-uuid", "harassment", env())).toBe("sent");
    const sent = JSON.parse(String(f.mock.calls[0][1]?.body)) as { channel: string; text: string };
    expect(sent.channel).toBe("C_MOD");
    expect(sent.text).toContain("0b5e-uuid");
    expect(sent.text).toContain("harassment");
    expect(sent.text).toContain("https://admin.example.test/admin/queue");
    expect(Object.keys(sent).sort()).toEqual(["blocks", "channel", "text", "unfurl_links", "unfurl_media"]);
  });

  it("honours the kill switch and dry run, and retries transient failures", async () => {
    const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", f);
    expect(await notifyDatingReport("r", "spam", env({ SLACK_OPS_ENABLED: "false" }))).toBe("suppressed");
    expect(await notifyDatingReport("r", "spam", env({ SLACK_DRY_RUN: "true" }))).toBe("dry_run");
    expect(f).not.toHaveBeenCalled();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await notifyDatingReport("r", "spam", env())).toBe("rejected");
    expect(f).toHaveBeenCalledTimes(3);
    expect(await notifyDatingReport("r", "spam", env({ SLACK_BOT_TOKEN: "" }))).toBe("unconfigured");
  });

  it("the report route passes only the new id and the category", () => {
    const src = readFileSync("modules/dating/src/server/app.ts", "utf8");
    expect(src).toContain("void notifyDatingReport(String(created.rows[0]?.id ?? \"\"), d.category);");
    expect(src).not.toMatch(/notifyDatingReport\([^)]*reason/);
  });
});
