// Operations screens: plain titles and row buttons, severity in words, no vendor names in the search panel.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [] as unknown[], extra: {} as Record<string, unknown>, admin: null as unknown }));
vi.mock("@/components/admin/kit", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/kit")>()),
  useList: () => ({ data: { rows: state.rows, total: state.rows.length, page: 1, take: 25, pages: 1, ...state.extra }, error: "", loading: false, reload: vi.fn(), params: { page: "1" }, set: vi.fn(), reset: vi.fn(), filtered: false }),
  useAdmin: () => ({ data: state.admin, error: "", loading: false, reload: vi.fn() }),
  usePerms: () => ({ can: () => true, me: "staff" }),
  useConfirm: () => ({ ask: vi.fn(), dialog: null }),
}));
vi.mock("@/components/ui/confirm-dialog", async (orig) => ({ ...(await orig<object>()), usePrompt: () => vi.fn() }));
import { AdminIncidents, AdminJobs, AdminSupport } from "@/components/admin/ops";

describe("operations screens", () => {
  it("lists incidents with severity in words, each opening its panel", () => {
    state.rows = [{ id: "i1", title: "Images load slowly", severity: "SEV3", status: "INVESTIGATING", summary: "", updates: [], createdAt: "2027-01-01T10:00:00Z", resolvedAt: null }];
    const html = renderToStaticMarkup(element(AdminIncidents));
    expect(html).toContain("Minor (SEV3)");
    expect(html).toMatch(/<button type="button" class="adm-q-item"[^>]*>.*Images load slowly/);
    expect(html).toContain("New incident");
    expect(html).not.toContain("#security");
  });
  it("names the support screen like its tab; counts sit on the filter chips", () => {
    state.rows = [{ id: "t1", subject: "Cannot sign in", name: "Sam", email: "s***@example.com", ip: "", status: "OPEN", notes: [], message: "Hi", createdAt: "2027-01-01T10:00:00Z" }];
    state.extra = { counts: { OPEN: 1 } };
    const html = renderToStaticMarkup(element(AdminSupport));
    expect(html).toContain(">Support tickets<");
    expect(html).toContain(">New<b>1</b>");
    expect(html).toMatch(/class="adm-q-item"[^>]*>.*Cannot sign in/);
    expect(html).not.toContain("adm-kpi-grid");
    state.extra = {};
  });
  it("explains refresh job columns without internal trigger codes", () => {
    state.rows = [{ id: "r1", status: "SUCCEEDED", trigger: "http", startedAt: "2027-01-01T10:00:00Z", finishedAt: null, eventsDeleted: 2, units: 3, fetched: 4, created: 1, updated: 0, failed: 0, error: "" }];
    state.admin = [];
    const html = renderToStaticMarkup(element(AdminJobs));
    expect(html).toContain("Refresh jobs and search usage");
    expect(html).toContain("Schedule or Run now");
    expect(html).toContain("Past events removed");
    expect(html).toContain('href="/admin/sources"');
    expect(html).not.toContain("SerpApi");
  });
});

describe("configuration", () => {
  it("groups settings by job and folds the long list of alert events away", async () => {
    const { AdminConfig, settingGroups } = await import("@/components/admin/insights");
    const keys = [{ key: "slack.eventsOff" }, { key: "creator.platformFeePercent" }, { key: "photos.safe" }, { key: "new.thing" }];
    expect(settingGroups(keys).map(([g, k]) => [g.title, k.map((x) => x.key)])).toEqual([
      ["Creators and money", ["creator.platformFeePercent"]],
      ["Moderation and dating photos", ["photos.safe"]],
      ["Staff alerts", ["slack.eventsOff"]],
      ["Other", ["new.thing"]],
    ]);
    state.admin = { keys: [{ key: "slack.eventsOff", value: [], help: "Alerts that are switched off. Events: incident.opened, errors.server.", updatedAt: null }] };
    const html = renderToStaticMarkup(element(AdminConfig));
    expect(html).toContain('href="#cfg-group-alerts"');
    expect(html).toContain("<summary>Show the event names</summary>incident.opened, errors.server</details>");
  });
});
