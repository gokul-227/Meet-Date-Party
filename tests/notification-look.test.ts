import { describe, expect, it } from "vitest";
import { mergeNotices, noticeLook } from "../src/lib/notification-look";

const row = (id: string, readAt: string | null, href = "/chats/a", type = "chat") => ({ id, type, text: "News " + id, href, readAt, createdAt: "2027-01-01T10:00:00Z" });

describe("notifications", () => {
  it("groups every kind under the place a member expects, also kinds it has never seen", () => {
    expect(noticeLook("event.waitlist.promoted")).toEqual({ area: "events", action: "See event" });
    expect(noticeLook("event.rsvp.request").action).toBe("Answer");
    expect(noticeLook("community", "Kim asked to join Runners.").action).toBe("Answer");
    expect(noticeLook("dating_match").area).toBe("dating");
    expect(noticeLook("something.new")).toEqual({ area: "other", action: "Open" });
  });
  it("merges news about the same thing and keeps the unread ones to mark", () => {
    const [first, other, ...rest] = mergeNotices([row("3", null), row("x", null, "/chats/b"), row("2", "2027-01-01T11:00:00Z"), row("1", null)], () => "Today");
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ id: "3", text: "News 3", more: 2, ids: ["3", "1"], readAt: null });
    expect(other).toMatchObject({ id: "x", more: 0, ids: ["x"] });
  });
  it("shows a row as new when only an older one is unread", () => {
    expect(mergeNotices([row("2", "2027-01-01T11:00:00Z"), row("1", null)], () => "Today")[0]).toMatchObject({ readAt: null, ids: ["1"] });
  });
  it("keeps the same news on different days apart", () => {
    const days = ["Today", "Yesterday"];
    expect(mergeNotices([row("2", null), row("1", null)], () => days.shift()!)).toHaveLength(2);
  });
});

it("dating account updates are filed under Dating and open", async () => {
  const { noticeLook } = await import("@/lib/notification-look");
  expect(noticeLook("dating_account")).toEqual({ area: "dating", action: "Open" });
});

it("never folds two decisions into one row, even with the same link", () => {
  const pay = (id: string, text: string) => ({ id, type: "payout", text, href: "/creator/earnings", readAt: null, createdAt: "2027-01-02T10:00:00Z" });
  const out = mergeNotices([pay("b", "€40.00 was not approved"), pay("a", "€12.50 was approved")], () => "Today");
  expect(out.map((n) => [n.text, n.more])).toEqual([["€40.00 was not approved", 0], ["€12.50 was approved", 0]]);
});
