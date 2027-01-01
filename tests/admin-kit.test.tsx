import { reportActions, ReportsEmpty } from "@/components/admin/trust";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { actionWords, Donut, Head, ListBody, Monogram, Pager, shortDay, signupHint, words } from "@/components/admin/kit";
import { bulkSummary } from "@/components/admin/people";

describe("staff console wording", () => {
  it("names the accounts a bulk action could not change", () => {
    const rows = [{ id: "1", username: "felix" }, { id: "2", username: "owner" }];
    expect(bulkSummary({ results: [{ id: "1", ok: true }] }, rows)).toBe("Done for 1 account.");
    expect(bulkSummary({ results: [{ id: "1", ok: true }, { id: "2", ok: false, error: "Only an owner can do this." }] }, rows))
      .toBe("Done for 1 account. Not changed: @owner (Only an owner can do this).");
  });
  it("makes stored names readable", () => {
    expect(words("admin.dating.report.reviewed")).toBe("Dating report reviewed");
    expect(words("fake_profile")).toBe("Fake profile");
    expect(shortDay("2026-12-20")).toBe("20 Dec");
    expect(shortDay(undefined)).toBe("");
  });
  it("describes staff actions as finished events", () => {
    expect(actionWords("admin.report.resolve")).toBe("Report resolved");
    expect(actionWords("admin.user.signout")).toBe("Member signed out everywhere");
    expect(actionWords("admin.pii.reveal")).toBe("Private details revealed");
    expect(actionWords("admin.billing.refund.request")).toBe("Billing refund requested");
    expect(actionWords("admin.dating.photo.rejected")).toBe("Dating photo rejected");
  });
  it("uses a letter as the monogram, not the @ of a username", () => {
    expect(renderToStaticMarkup(<Monogram label="@elif" />)).toContain(">E<");
    expect(renderToStaticMarkup(<Monogram label="" />)).toContain(">?<");
  });
  it("never calls zero sign-ups above average", () => {
    expect(signupHint(0, 0)).toBe("None in the past 7 days");
    expect(signupHint(0, 14)).toContain("below the 7-day average of 2 a day");
    expect(signupHint(3, 14)).toContain("above");
  });
});

it("uses the current theme for staff chart segments", () => {
  const html = renderToStaticMarkup(<Donut title="Activity" items={[{ label: "Posts", value: 3 }, { label: "Events", value: 1 }]} />);
  expect(html).toContain('stroke="var(--brand)"');
  expect(html).toContain('stroke="var(--cat-violet-fg)"');
});

it("distinguishes a filtered report list from an empty social queue", () => {
  const render = (filtered: boolean) => renderToStaticMarkup(
    <ReportsEmpty filtered={filtered} reset={() => {}} reload={() => {}} />,
  );
  expect(render(true)).toContain("Show all open reports");
  expect(render(true)).not.toContain("No open social reports");
  expect(render(false)).toContain('href="/admin/queue"');
  expect(render(false)).toContain("Refresh");
});

it("offers only explicit suspension for account reports", () => {
  const actions = reportActions("USER", "@demo");
  expect(actions.map(a => a.label)).toEqual(["Suspend account", "Resolve, no action", "Dismiss"]);
  expect(actions[0].extra).toEqual({ action: "SUSPEND_USER" });
  expect(actions[0].consequence).toContain("@demo will be signed out");
  expect(reportActions("EVENT")[0].label).toBe("Cancel and unlist event");
  expect(reportActions("COMMENT")[0].consequence).toContain("permanently");
});

describe("list empty states", () => {
  const state = (filtered: boolean) => ({
    data: { rows: [], total: 0, page: 1, take: 25, pages: 0 }, error: "", loading: false, reload: () => {},
    params: { page: "1" }, set: () => {}, reset: () => {}, filtered,
  }) as unknown as Parameters<typeof ListBody>[0]["state"];
  const render = (filtered: boolean) =>
    renderToStaticMarkup(<ListBody state={state(filtered)} caption="Creators" cols={["Creator"]} empty="No creators are waiting for approval." row={() => null} />);
  it("offers Refresh, not a reset, when nothing is filtered", () => {
    const html = render(false);
    expect(html).toContain("No creators are waiting for approval.");
    expect(html).toContain(">Refresh<");
    expect(html).not.toContain("Reset filters");
    expect(html).not.toContain("Pagination");
  });
  it("offers Reset filters when a search or filter hides rows", () => {
    const html = render(true);
    expect(html).toContain("Nothing matches this search or filter");
    expect(html).toContain(">Reset filters<");
  });
  it("shows paging buttons only when there is another page", () => {
    expect(renderToStaticMarkup(<Pager page={1} pages={1} total={3} onPage={() => {}} />)).not.toContain("Next");
    expect(renderToStaticMarkup(<Pager page={1} pages={2} total={30} onPage={() => {}} />)).toContain("page 1 of 2");
  });
});

describe("page heads", () => {
  it("does not mistake words containing \"age\" for age verification", () => {
    expect(renderToStaticMarkup(<Head title="Usage and limits" />)).toContain("adm-accent-blue");
    expect(renderToStaticMarkup(<Head title="Age verification" />)).toContain("adm-accent-purple");
    expect(renderToStaticMarkup(<Head title="Revenue" />)).not.toContain("adm-accent-teal");
    expect(renderToStaticMarkup(<Head title="Nightlife venues" />)).toContain("adm-accent-teal");
  });
});
