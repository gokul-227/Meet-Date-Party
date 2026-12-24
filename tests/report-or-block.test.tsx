// The shared "Report or block" control: the button is reachable on people, chats, outings, communities and events,
// and the dialog offers to block the person behind the content.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

describe("report or block", () => {
  it("renders a labelled report button", async () => {
    const { ReportButton } = await import("@/components/safety/report-or-block");
    const html = renderToStaticMarkup(element(ReportButton, { targetType: "USER", targetId: "u1", person: { username: "sam", name: "Sam" } }));
    expect(html).toContain("<button");
    expect(html).toContain("Report or block");
    const plain = renderToStaticMarkup(element(ReportButton, { targetType: "EVENT", targetId: "e1" }));
    expect(plain).toContain("Report");
    expect(plain).not.toContain("block");
  });

  it("dialog offers blocking the person and asks for a reason", async () => {
    const { ReportOrBlockDialog } = await import("@/components/safety/report-or-block");
    const html = renderToStaticMarkup(
      element(ReportOrBlockDialog, { targetType: "MESSAGE", targetId: "m1", person: { username: "sam", name: "Sam" }, onClose: () => {} }),
    );
    expect(html).toContain("Report this message");
    expect(html).toContain("Also block @sam");
  });

  it("every surface that shows people or their content uses it", async () => {
    const { readFileSync } = await import("node:fs");
    for (const [file, type] of [
      ["src/components/pages/messages-page.tsx", "USER"],
      ["src/components/discovery/soc-chat.tsx", "MESSAGE"],
      ["src/components/discovery/outing/outing-detail.tsx", "OUTING"],
      ["src/components/discovery/community/community-page.tsx", "COMMUNITY"],
      ["src/components/discovery/community/members.tsx", "USER"],
      ["src/components/discovery/ev-detail.tsx", "EVENT"],
    ]) {
      expect(readFileSync(file, "utf8"), file).toMatch(new RegExp(`<ReportButton[\\s\\S]*?targetType="${type}"`));
    }
  });
});
