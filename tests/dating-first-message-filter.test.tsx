// First-message word filter: the shared matcher catches the built-in scam phrases, and staff see held messages
// with Release and Discard in Dating safety.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { screenText } from "@/lib/text-screen";

const overview = vi.hoisted(() => ({
  loading: false, hasMorePhotos: false, users: [], reports: [], pendingPhotos: [{ id: "sample", name: "Taylor", moderation_status: "pending", result: "forbidden", model: "internal-model", scores: [] }], pendingVerifications: [],
  stats: { users: 1, matches: 1, messages: 1, reports: 0 },
  heldMessages: [{ id: "h1", sender_id: "u1", sender_name: "Sam", body: "Send money by gift card", terms: ["gift card", "send money"], created_at: "2027-01-01T10:00:00Z" }],
}));
vi.mock("@/components/admin/kit", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/kit")>()),
  useAdmin: () => ({ data: overview, error: "", loading: overview.loading, reload: vi.fn() }),
  usePerms: () => ({ can: () => true }),
  useConfirm: () => ({ ask: vi.fn(), dialog: null }),
}));
import { AdminDatingSafety } from "@/components/admin/dating-safety";

describe("first-message word filter", () => {
  it("the built-in first-message terms match common scam wording, including spacing and leetspeak", () => {
    const src = readFileSync("modules/dating/src/server/first-message.ts", "utf8");
    const terms = [...src.matchAll(/"([a-z ]+)"/g)].map((m) => m[1]).filter((t) => src.indexOf(`"${t}"`) < src.indexOf("] as const"));
    expect(terms).toContain("cash app");
    expect(screenText("pay me on CA$H   APP pls", terms).hits).toEqual(["cash app"]);
    expect(screenText("Let us grab a coffee on Sunday?", terms).ok).toBe(true);
  });

  it("explains the photo queue without exposing model labels or incomplete scores", () => {
    const html = renderToStaticMarkup(element(AdminDatingSafety));
    expect(html).toContain("Other filters include past decisions");
    expect(html).toContain("Pending · Priority");
    expect(html).not.toContain("internal-model");
    expect(html).not.toContain("NaN");
  });

  it("withholds the previous photo decisions while the next page loads", () => {
    overview.loading = true;
    try {
      const html = renderToStaticMarkup(element(AdminDatingSafety));
      expect(html).toContain("Loading photos…");
      expect(html).not.toContain("Photo added by Taylor");
      expect(html).not.toContain(">Approve<");
    } finally {
      overview.loading = false;
    }
  });

  it("offers Next only when another photo exists beyond a full page", () => {
    const original = overview.pendingPhotos;
    try {
      overview.pendingPhotos = Array.from({ length: 50 }, (_, i) => ({ ...original[0], id: String(i) }));
      const page = () => renderToStaticMarkup(element(AdminDatingSafety));
      expect(page()).toContain("Photos 1–50");
      expect(page().match(/Photo added by Taylor/g)).toHaveLength(24);
      expect(page()).toContain("Show the other 26 photos on this page");
      expect(page()).not.toContain(">Next<");
      overview.hasMorePhotos = true;
      expect(page()).toContain(">Next<");
    } finally {
      overview.pendingPhotos = original;
      overview.hasMorePhotos = false;
    }
  });

  it("links to each part of the long dating page", () => {
    const html = renderToStaticMarkup(element(AdminDatingSafety));
    for (const id of ["dating-reports", "dating-held", "dating-verify", "dating-photos", "dating-members"]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Messages on hold (1)");
  });

  it("staff see held messages with the matched words and can release or discard them", () => {
    const html = renderToStaticMarkup(element(AdminDatingSafety));
    expect(html).toContain("First messages on hold");
    expect(html).toContain("<strong>Sam</strong>");
    expect(html).toContain("matched words: gift card, send money");
    expect(html).toContain("Send money by gift card");
    expect(html).toMatch(/>Release</);
    expect(html).toMatch(/>Discard</);
  });
});
