// Content screens: a comment names the post it was left on, and long text is clamped inside the cell.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => ({ value: [] as unknown[] }));
vi.mock("@/components/admin/kit", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/kit")>()),
  useList: () => ({ data: { rows: rows.value, total: rows.value.length, page: 1, take: 25, pages: 1 }, error: "", loading: false, reload: vi.fn(), params: { page: "1" }, set: vi.fn(), reset: vi.fn(), filtered: false }),
  usePerms: () => ({ can: () => true, me: "staff" }),
  useConfirm: () => ({ ask: vi.fn(), dialog: null }),
}));
import { AdminComments, AdminPosts } from "@/components/admin/content";

const author = { id: "u1", username: "sam", name: "Sam Rivera" };
describe("content screens", () => {
  it("shows the post a comment belongs to instead of its id", () => {
    rows.value = [
      { id: "c1", body: "Great photo", postId: "post-abcdefghijk", createdAt: "2027-01-01T10:00:00Z", author, post: { body: "Sunset over the river", author: { username: "maya" } } },
      { id: "c2", body: "Nice", postId: "post-gone", createdAt: "2027-01-01T10:00:00Z", author, post: null },
    ];
    const html = renderToStaticMarkup(element(AdminComments));
    expect(html).toContain("Sunset over the river");
    expect(html).toContain("by @maya");
    expect(html).toContain("Post no longer available");
    expect(html).not.toContain("post-abcde");
  });
  it("clamps long post text inside the cell, not on the cell", () => {
    rows.value = [{ id: "p1", body: "A long post", visibility: "PUBLIC", removed: false, createdAt: "2027-01-01T10:00:00Z", author, community: null, _count: { likes: 0, comments: 0, reports: 0 } }];
    const html = renderToStaticMarkup(element(AdminPosts));
    expect(html).toContain('<div class="adm-clip">A long post</div>');
    expect(html).not.toContain('td class="adm-clip"');
  });
});
