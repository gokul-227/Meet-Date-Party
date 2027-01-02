import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PERMISSIONS } from "@/lib/admin/permissions";
import { CONSOLE_SCREENS } from "@/lib/admin/routes";
import AdminConsole, { Directory, SECTIONS, sectionsFor } from "@/components/admin/console";
import { Table } from "@/components/admin/kit";
import { StaffLogin } from "@/components/admin/staff-login";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) }));

describe("Staff console layout", () => {
  const routes = SECTIONS.flatMap((section) => section.items.map(([slug]) => slug));

  const aliases = ["reports", "content", "matches", "payments", "transactions"];

  it("keeps all section routes distinct", () => {
    expect(SECTIONS).toHaveLength(11);
    expect(new Set([...routes, ...aliases])).toEqual(new Set(["", ...CONSOLE_SCREENS]));
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes).toEqual(expect.arrayContaining(["queue", "moderation", "users", "events", "imports", "audit", "staff"]));
  });

  it.each([...routes, ...aliases])("renders the shell for /admin/%s before fetching data", (slug) => {
    const html = renderToStaticMarkup(element(AdminConsole, { route: "/admin/" + slug, staff: { id: "s1", name: "", avatarId: null, tier: "OWNER", permissions: Object.keys(PERMISSIONS) } }));
    expect(html).toContain('id="adm-main"');
    expect(html).toContain('aria-label="All sections"');
    expect(html).toContain(">More</button>");
    expect(html).not.toContain("Unknown admin screen");
    expect(html.match(/<main\b/g)).toHaveLength(1);
  });

  it("keeps table headers and labels for small screens", () => {
    const head = ["Source", "Status"];
    const render = (children: React.ReactNode) => renderToStaticMarkup(element(Table, { caption: "Sources", head, children }));
    expect(render(null)).toContain("No records yet");
    expect(render(null)).toContain('scope="col"');
    const html = render(element("tr", { key: "row" }, element("td"), element("td")));
    expect(html).toContain('data-label="Source"');
    expect(html).toContain('data-label="Status"');
    expect(html).toContain(">Details</button>");
  });

  it("keeps local pages separate from API pages", () => {
    const rows = Array.from({ length: 21 }, (_, index) => element("tr", { key: index }, element("td")));
    const render = (serverPage: boolean) => renderToStaticMarkup(element(Table, { caption: "Results", head: ["Item"], serverPage, children: rows }));
    expect(render(false)).toContain("page 1 of 2");
    expect(render(false).match(/data-label="Item"/g)).toHaveLength(20);
    expect(render(true).match(/data-label="Item"/g)).toHaveLength(21);
    expect(render(true)).not.toContain('aria-label="Pagination"');
  });

  it("identifies the staff sign-in page", () => {
    expect(renderToStaticMarkup(element(StaffLogin, { next: "/admin" }))).toContain("Meet Date Party Admin");
  });
});

it("lists permitted screens directly and filters by section or screen name", () => {
  const render = (filter: string) => renderToStaticMarkup(element(Directory, {
    sections: sectionsFor(["content.read"]), mod: "duplicates", filter, setFilter: () => {},
  }));
  expect(render("")).not.toContain("/admin/staff");
  expect(render("")).toContain("/admin/comments");
  expect(render(" imports ")).toContain('/admin/duplicates');
  expect(render("DUPL")).toContain('aria-current="page"');
  expect(render("DUPL")).not.toContain("/admin/imports");
  expect(render("xyz")).toContain("No screens match");
});

it("tailors first steps to staff access", () => {
  const render = (permissions: string[]) => renderToStaticMarkup(element(AdminConsole, {
    route: "/admin", staff: { id: "s1", name: "", avatarId: null, tier: null, permissions },
  }));
  expect(render(["dashboard.read"])).toContain("Dismiss tips");
  expect(render(["dashboard.read"])).not.toContain("Open the moderation queue");
  expect(render(["dashboard.read", "reports.read"])).toContain('href="/admin/queue"><span class="adm-steps__n"');
});

it("offers only searchable records and queue shortcuts the staff member can open", () => {
  const render = (permissions: string[]) => renderToStaticMarkup(element(AdminConsole, {
    route: "/admin", staff: { id: "staff", name: "", avatarId: null, tier: null, permissions },
  }));
  const limited = render(["dashboard.read"]);
  expect(limited).not.toContain("Search admin");
  expect(limited).toContain("Use Explore everything");
  expect(limited.split("</header>")[0]).not.toContain('href="/admin/queue"');
  expect(render(["users.read"])).toContain('aria-label="Search admin: People"');
  expect(render(["content.read"])).toContain('aria-label="Search admin: Posts, Events, Venues"');
  expect(render(["reports.read"])).toContain('href="/admin/queue"');
});
