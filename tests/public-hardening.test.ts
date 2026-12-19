import { afterEach, expect, it, vi } from "vitest";
import { politeFetch } from "@/lib/aggregation/http";
import { readFileSync } from "node:fs";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("refuses private or credentialed feed URLs and keeps URLs out of errors", async () => {
  const request = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", request);
  for (const url of [
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://localhost/",
    "https://db.internal/",
    "https://user:pw@feed.example.org/",
    "file:///etc/passwd",
    "invalid",
  ]) {
    await expect(politeFetch(url, { retries: 0 })).rejects.toThrow(/^Unapproved import destination\.$/);
  }
  expect(request).not.toHaveBeenCalled();
  await politeFetch("https://feed.example.org/calendar", { retries: 0 });
  expect(request).toHaveBeenCalledWith("https://feed.example.org/calendar", expect.anything());
});

it("keeps actions pinned on hosted runners and requires the production environment", () => {
  for (const file of [".github/workflows/ci.yml", ".github/workflows/deploy.yml",
    "modules/dating/.github/workflows/ci.yml"]) {
    const yaml = readFileSync(file, "utf8");
    expect(yaml).not.toMatch(/pull_request_target|self-hosted/);
    expect(yaml).toContain("persist-credentials: false");
    for (const [, ref] of yaml.matchAll(/uses:\s*(\S+)/g)) {
      expect(ref).toMatch(/@[a-f0-9]{40}$/);
    }
    if (file.endsWith("deploy.yml")) expect(yaml).toContain("environment: production");
  }
});
