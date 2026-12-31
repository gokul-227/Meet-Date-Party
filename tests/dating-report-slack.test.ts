// Dating reports reach #mdp-moderation as the report id, the category and the queue link only.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyDatingReport } from "../modules/dating/src/server/ops-slack";

import { POST } from "../src/app/api/ops/dating-report/route";
import { post } from "@/lib/slack";

vi.mock("@/lib/slack", () => ({ post: vi.fn(), adminLink: (path: string) => path }));
const reportId = "a43195fc-7871-46f8-b061-38792e1b467b";
const env = { NODE_ENV: "test", DATING_REPORT_SECRET: "test", DATING_REPORT_URL: "https://example.test/api/ops/dating-report" } as NodeJS.ProcessEnv;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("dating report notice", () => {
  it("uses the app policy and a stable dedup key", async () => {
    vi.stubEnv("DATING_REPORT_SECRET", "test");
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => POST(new Request(url, init)));
    expect(await notifyDatingReport(reportId, "harassment", env)).toBe("accepted");
    expect(post).toHaveBeenCalledWith("moderation.report", expect.any(String),
      { report: reportId, category: "harassment", queue: "/admin/queue" }, { dedupKey: "dating:" + reportId });
  });

  it("rejects unauthorized calls and unstructured fields", async () => {
    vi.stubEnv("DATING_REPORT_SECRET", "test");
    const send = (token: string, extra = {}) => POST(new Request("https://example.test", {
      method: "POST", headers: { authorization: "Bearer " + token },
      body: JSON.stringify({ reportId, category: "other", ...extra }),
    }));
    expect((await send("nope")).status).toBe(401);
    expect((await send("test", { reason: "private" })).status).toBe(400);
    expect((await send("test", { category: "unknown" })).status).toBe(400);
    expect(post).not.toHaveBeenCalled();
  });

  it("respects local suppression and dry run", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect(await notifyDatingReport(reportId, "other", { ...env, SLACK_OPS_ENABLED: "false" })).toBe("suppressed");
    expect(await notifyDatingReport(reportId, "other", { ...env, SLACK_DRY_RUN: "true" })).toBe("dry_run");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("the report route passes only the new id and the category", () => {
    const src = readFileSync("modules/dating/src/server/app.ts", "utf8");
    expect(src).toContain("void notifyDatingReport(String(created.rows[0]?.id ?? \"\"), d.category);");
    expect(src).not.toMatch(/notifyDatingReport\([^)]*reason/);
  });
});
