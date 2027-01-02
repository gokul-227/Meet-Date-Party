// People: the screen is named like its tab, and Select all sits above the table with a hint on what selection is for.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
const detail = {
  user: { ...{ id: "u2", username: "xav", name: "Xav Nuisance", email: "x***@example.com", role: "SUBSCRIBER", staffRole: null, suspended: true, emailVerifiedAt: null, createdAt: "2027-01-01T10:00:00Z" }, creator: null, oauthAccounts: [], _count: { sessions: 0, posts: 2, comments: 0, eventsCreated: 0, communitiesOwned: 0 } },
  lastSession: null, entitlements: { subscriptions: [], purchases: [], tips: 0, activeSubscribers: 0 }, reportsAgainst: 3, audits: [], slackLinks: 0, datingAgeLockedAt: null,
  suspension: { reason: "Posts about another member every day.", since: "2027-01-02T10:00:00Z", by: "mod", appeal: "I will stop.", appealedAt: "2027-01-02T11:00:00Z", decision: null },
};

const rows = [{ id: "u1", username: "sam", name: "Sam Rivera", email: "s***@example.com", role: "SUBSCRIBER", staffRole: null, suspended: false, createdAt: "2027-01-01T10:00:00Z", _count: { sessions: 1 } }];
vi.mock("@/components/admin/kit", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/kit")>()),
  useList: () => ({ data: { rows, total: 1, page: 1, take: 25, pages: 1 }, error: "", loading: false, reload: vi.fn(), params: { page: "1" }, set: vi.fn(), reset: vi.fn(), filtered: false }),
  useAdmin: (path: string) => ({ data: path.startsWith("console/users/") ? detail : { rows: [] }, error: "", loading: false, reload: vi.fn() }),
  usePerms: () => ({ can: () => true, me: "staff", tier: "OWNER" }),
  useConfirm: () => ({ ask: vi.fn(), dialog: null }),
}));
import { AdminStaff, AdminUsers } from "@/components/admin/people";

describe("People screen", () => {
  it("is titled People and offers Select all before the rows", () => {
    const html = renderToStaticMarkup(element(AdminUsers));
    expect(html).toContain(">People<");
    expect(html).not.toContain("User directory");
    const select = html.indexOf("Select all on this page");
    expect(select).toBeGreaterThan(-1);
    expect(select).toBeLessThan(html.indexOf("Sam Rivera"));
    expect(html).toContain("suspend or unsuspend several at once");
  });
});

describe("Person page", () => {
  it("opens from ?open=<id> with the suspension, its reason and the appeal before the facts", () => {
    query = "open=u2";
    const html = renderToStaticMarkup(element(AdminUsers));
    query = "";
    expect(html).toContain("Xav Nuisance");
    expect(html).toContain('href="/admin/users"');
    const why = html.indexOf("Suspended since");
    expect(why).toBeGreaterThan(-1);
    expect(html).toContain("by @mod");
    expect(html).toContain("Posts about another member every day.");
    expect(html).toContain("Decide it in the queue");
    expect(why).toBeLessThan(html.indexOf("Unsuspend"));
    expect(html.indexOf("Unsuspend")).toBeLessThan(html.indexOf(">Account<"));
    expect(html.indexOf(">Account<")).toBeLessThan(html.indexOf("Delete account"));
  });
  it("links each row to its person page instead of a pop-up", () => {
    const html = renderToStaticMarkup(element(AdminUsers));
    expect(html).toContain('href="/admin/users?open=u1"');
  });
});

describe("Staff screen", () => {
  it("tells an owner how to add staff and links to People", () => {
    const html = renderToStaticMarkup(element(AdminStaff));
    expect(html).toContain("Staff and roles");
    expect(html).toContain("To add staff");
    expect(html).toContain('href="/admin/users"');
  });
});
