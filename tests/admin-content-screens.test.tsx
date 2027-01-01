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

describe("event decisions", () => {
  it("offers only publish or reject for a submission, and hide or feature once live", async () => {
    const { eventActions } = await import("@/components/admin/listings");
    const keys = (status: string, visibility = "PUBLIC", tags: string[] = []) => eventActions({ status, visibility, tags } as never).map((a) => a.key);
    expect(keys("PENDING_REVIEW")).toEqual(["publish", "reject"]);
    expect(keys("PUBLISHED")).toEqual(["cancel", "hide", "feature"]);
    expect(keys("PENDING_REVIEW", "UNLISTED", ["featured"])).toEqual(["publish", "reject", "unhide", "unfeature"]);
  });
});

describe("data source wording", () => {
  it("says sync intervals in words", async () => {
    const { everyWords } = await import("@/components/admin/sources");
    expect(everyWords(1440)).toBe("Once a day");
    expect(everyWords(90)).toBe("Every 1 h 30 min");
    expect(everyWords(15)).toBe("Every 15 min");
    expect(everyWords(2880)).toBe("Every 2 days");
    expect(everyWords(60)).toBe("Every hour");
  });
});
