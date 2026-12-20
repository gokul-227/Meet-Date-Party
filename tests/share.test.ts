import { describe, expect, it } from "vitest";
import { mailtoHref, whatsappHref, withRef } from "@/lib/share";

describe("share links", () => {
  const c = { url: "https://example.test/events/a?ref=x1", title: "Jazz & Wine", text: "Come along?" };
  it("builds WhatsApp and email links with everything encoded", () => {
    const wa = new URL(whatsappHref(c));
    expect(wa.origin).toBe("https://wa.me");
    expect(wa.searchParams.get("text")).toBe("Come along?\nhttps://example.test/events/a?ref=x1");
    expect(mailtoHref(c)).toBe("mailto:?subject=Jazz%20%26%20Wine&body=" + encodeURIComponent("Come along?\r\n\r\nhttps://example.test/events/a?ref=x1\r\n"));
  });
  it("cannot be used to inject mail headers", () => {
    expect(mailtoHref({ ...c, title: "Hi&bcc=a@b.test\r\nBcc: x" }).slice(7).split("&")).toHaveLength(2);
  });
  it("adds the invite code and keeps query and hash", () => {
    expect(withRef("/events/a", null)).toBe("/events/a");
    expect(withRef("/events/a", "abc")).toBe("/events/a?ref=abc");
    expect(withRef("/ideas/x?mood=cheap#idea-a", "abc")).toBe("/ideas/x?mood=cheap&ref=abc#idea-a");
    expect(withRef("/events/a?ref=old", "new")).toBe("/events/a?ref=new");
  });
});
