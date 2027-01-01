import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { adminV2Permission, consolePermission, permissionsOf, type Permission, type StaffRole } from "@/lib/admin/permissions";
import { SCREEN_CHANGE, SCREEN_READ, canOpen } from "@/lib/admin/screens";
import { CONSOLE_SCREENS } from "@/lib/admin/routes";
import AdminConsole, { SECTIONS, sectionsFor } from "@/components/admin/console";
import { RowActions, StaffPerms } from "@/components/admin/kit";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const rights = (staffRole: StaffRole) => permissionsOf({ role: "ADMIN", suspended: false, staffRole } as User);
const staff = (tier: StaffRole) => ({ id: "s1", name: "Sam", avatarId: null, tier, permissions: rights(tier) });
const page = (tier: StaffRole, route: string) => renderToStaticMarkup(element(AdminConsole, { route, staff: staff(tier) }));
const slugs = (tier: StaffRole) => sectionsFor(rights(tier)).flatMap((s) => s.items.map(([slug]) => slug));

// The API each screen reads, where its name differs from the screen.
const CONSOLE_API: Record<string, string> = {
  "": "dashboard", queue: "queue", users: "users", staff: "staff", blocks: "blocks", creators: "creators", posts: "posts", comments: "comments",
  communities: "communities", outings: "outings", web: "web-posts", jobs: "jobs", support: "support", flags: "flags", announcements: "announcements",
  incidents: "incidents", integrations: "integrations", usage: "usage", seo: "seo", audit: "audit", security: "security",
  plans: "billing", subscriptions: "billing", purchases: "billing", refunds: "billing", revenue: "billing",
};
const V2_API: Record<string, string> = {
  moderation: "reports", age: "age", events: "events", venues: "venues", organizers: "organizers", categories: "categories",
  config: "config", analytics: "analytics", payouts: "payouts",
};

describe("staff console follows the role", () => {
  it("has a rule for every screen in the menu", () => {
    for (const [slug] of SECTIONS.flatMap((s) => s.items)) expect(SCREEN_READ, slug || "overview").toHaveProperty([slug]);
    for (const slug of Object.keys(SCREEN_CHANGE)) expect(CONSOLE_SCREENS.has(slug), slug).toBe(true);
  });
  it.each(Object.entries(CONSOLE_API))("screen %s asks for the same right as its API (console/%s)", (slug, mod) => {
    expect(SCREEN_READ[slug]).toBe(consolePermission("GET", mod));
  });
  it.each(Object.entries(V2_API))("screen %s asks for the same right as its API (admin-v2/%s)", (slug, mod) => {
    expect(SCREEN_READ[slug]).toBe(adminV2Permission("GET", mod));
    if (SCREEN_CHANGE[slug]) expect(SCREEN_CHANGE[slug]).toBe(adminV2Permission("POST", mod));
  });
  it("shows owners everything and lower roles only what they can open", () => {
    expect(slugs("OWNER")).toEqual(SECTIONS.flatMap((s) => s.items.map(([slug]) => slug)));
    const support = slugs("SUPPORT");
    expect(support).toEqual(expect.arrayContaining(["", "queue", "users", "support"]));
    for (const hidden of ["audit", "config", "revenue", "jobs", "analytics", "flags"]) expect(support).not.toContain(hidden);
    expect(sectionsFor(rights("MODERATOR")).map((s) => s.name)).not.toContain("Billing");
  });
  it("explains a section outside the role instead of failing to load it", () => {
    const html = page("SUPPORT", "/admin/revenue");
    expect(html).toContain("Not part of your role</h1>");
    expect(html).not.toContain('href="/admin/audit"');
    expect(page("OWNER", "/admin/revenue")).not.toContain("Not part of your role");
    expect(canOpen(rights("SUPPORT"), "unknown-screen")).toBe(true);
  });
  it("says when a page can only be looked at, and hides the buttons", () => {
    expect(page("SUPPORT", "/admin/events")).toContain("Your role can look at this page but not change it.");
    expect(page("MODERATOR", "/admin/events")).not.toContain("but not change it");
    const actions = (tier: StaffRole, need: Permission) =>
      renderToStaticMarkup(element(StaffPerms, { value: staff(tier) }, element(RowActions, { base: "x", need, actions: [{ key: "hide", label: "Hide" }], onDone: () => {} })));
    expect(actions("SUPPORT", "listings.manage")).toBe("");
    expect(actions("MODERATOR", "listings.manage")).toContain("Hide");
  });
});
