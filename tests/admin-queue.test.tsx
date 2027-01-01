import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Decide, QueueItem } from "@/components/admin/queue";
import { Head, StaffPerms } from "@/components/admin/kit";
import type { QueueRow } from "@/lib/admin/queue";

vi.mock("@/components/admin/queue.css", () => ({}));

const row = (over: Partial<QueueRow> = {}): QueueRow => ({
  key: "social:r1", source: "social", id: "r1", status: "OPEN", targetType: "USER", targetId: "u1", targetLabel: "@dee",
  targetHref: "/u/dee", priority: false, reason: "Sends spam links", category: null, reporter: "@ana", createdAt: new Date().toISOString(),
  actionHref: "/admin/moderation", ...over,
});
const staff = (permissions: string[], el: React.ReactElement) =>
  renderToStaticMarkup(<StaffPerms.Provider value={{ tier: "OWNER", permissions }}>{el}</StaffPerms.Provider>);

describe("moderation queue", () => {
  it("opens social reports in place and sends dating reports to their own screen", () => {
    expect(renderToStaticMarkup(<QueueItem row={row()} active onPick={() => {}} />)).toMatch(/<button[^>]*aria-current="true"/);
    const dating = renderToStaticMarkup(<QueueItem row={row({ source: "dating", actionHref: "/admin/dating#dating-reports" })} active={false} onPick={() => {}} />);
    expect(dating).toContain('href="/admin/dating#dating-reports"');
    expect(dating).toContain("Open in Dating safety");
  });
  it("shows the report, what was reported, other reports about it and every decision", () => {
    const html = staff(["reports.manage"], <Decide row={row()} related={[row({ key: "social:r2", id: "r2", reason: "Same spam" })]} onBack={() => {}} onDone={() => {}} />);
    expect(html).toContain("Sends spam links");
    expect(html).toContain('href="/u/dee"');
    expect(html).toContain("1 more report about this");
    for (const label of ["Suspend account", "Resolve, no action", "Dismiss"]) expect(html).toContain(label);
    expect(html).toContain("Choose a decision");
  });
  it("keeps decisions away from staff who may only read reports, and closed reports", () => {
    expect(staff([], <Decide row={row()} related={[]} onBack={() => {}} onDone={() => {}} />)).toContain("can read reports but not decide them");
    expect(staff(["reports.manage"], <Decide row={row({ status: "RESOLVED" })} related={[]} onBack={() => {}} onDone={() => {}} />)).toContain("This report is closed");
  });
  it("has a compact head for work screens", () => {
    const html = renderToStaticMarkup(<Head compact title="Moderation queue" />);
    expect(html).toContain("adm-head--compact");
    expect(html).not.toContain("adm-head__art");
  });
});
