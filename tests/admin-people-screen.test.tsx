// People: the screen is named like its tab, and Select all sits above the table with a hint on what selection is for.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const rows = [{ id: "u1", username: "sam", name: "Sam Rivera", email: "s***@example.com", role: "SUBSCRIBER", staffRole: null, suspended: false, createdAt: "2027-01-01T10:00:00Z", _count: { sessions: 1 } }];
vi.mock("@/components/admin/kit", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/kit")>()),
  useList: () => ({ data: { rows, total: 1, page: 1, take: 25, pages: 1 }, error: "", loading: false, reload: vi.fn(), params: { page: "1" }, set: vi.fn(), reset: vi.fn(), filtered: false }),
  useAdmin: () => ({ data: { rows: [] }, error: "", loading: false, reload: vi.fn() }),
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

describe("Staff screen", () => {
  it("tells an owner how to add staff and links to People", () => {
    const html = renderToStaticMarkup(element(AdminStaff));
    expect(html).toContain("Staff and roles");
    expect(html).toContain("To add staff");
    expect(html).toContain('href="/admin/users"');
  });
});
