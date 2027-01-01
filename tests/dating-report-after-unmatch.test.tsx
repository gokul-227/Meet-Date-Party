// Report after unmatch: Matches lists people from matches that ended in the last 30 days, with a Report button.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => ({ value: { data: null as unknown, error: "", loading: false, reload: vi.fn() } }));
vi.mock("@/components/dating/context", () => ({ MATCH_PAGE: 20, useLoad: () => load.value, useMatches: () => load.value }));
vi.mock("react-router-dom", () => ({ Link: () => null, useNavigate: () => () => {} }));

import { EndedMatches } from "@/components/dating/matches";

const row = (over: object) => ({ id: "m1", peer_id: "p1", name: "Sam", ended: "unmatched", ended_at: "2027-01-01T10:00:00Z", report_until: "2027-01-31T10:00:00Z", reported: false, ...over });
const render = () => renderToStaticMarkup(element(EndedMatches));

describe("ended matches on the Matches page", () => {
  it("offers Report for each person until they are reported", () => {
    load.value = { ...load.value, data: { report_days: 30, items: [row({}), row({ id: "m2", peer_id: "p2", name: "Alex", ended: "blocked", reported: true })] } };
    const html = render();
    expect(html).toContain("Ended in the last 30 days");
    expect(html).toContain("You can still report someone for 30 days after a match ends.");
    expect(html).toMatch(/<strong>Sam<\/strong>.*Unmatched 1 Jan 2027 · report until 31 Jan 2027/);
    expect(html).toContain('aria-label="Report Sam"');
    expect(html).toMatch(/<strong>Alex<\/strong>.*Blocked/);
    expect(html).not.toContain('aria-label="Report Alex"');
    expect(html).toContain(">Reported<");
  });

  it("shows nothing when no match ended recently, and a retry when loading failed", () => {
    load.value = { ...load.value, data: { report_days: 30, items: [] }, error: "" };
    expect(render()).toBe("");
    load.value = { ...load.value, data: null, error: "Network error" };
    expect(render()).toContain("This did not load");
  });
});
