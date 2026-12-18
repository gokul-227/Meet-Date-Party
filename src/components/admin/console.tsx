"use client";
// Staff console for admin.meet-date-party.com (layout mirrors admin.remoteaiplatform.com): section tabs in the
// top bar, the active section's module groups in the left nav, one screen per /admin/<module> route.
// Authorization: the page checks the ADMIN role before rendering; every console/admin-v2 API re-checks it.
// Shared services: src/lib/admin/* (also used by Slack /mdp). Slack link-code panel: ./slack-link.tsx.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Menu, ShieldCheck, X, LayoutDashboard, Users, CalendarDays, Database, CreditCard, LifeBuoy, Settings, ClipboardList, type LucideIcon } from "lucide-react";
import { Button, Card, EmptyState, ThemeToggle } from "@/components/ui";
import { api } from "@/lib/client";
import { AdminSources } from "./sources";
import { AdminEvents, AdminNightlife, AdminOrganizers, AdminVenues } from "./listings";
import { AdminAge, AdminModeration, AdminPayouts } from "./trust";
import { AdminAnalytics, AdminCategories, AdminConfig } from "./insights";
import { AdminStaff, AdminUsers } from "./people";
import { AdminQueue } from "./queue";
import { AdminBlocks, AdminComments, AdminCommunitiesV3, AdminCreators, AdminOutings, AdminPosts } from "./content";
import { AdminPlans, AdminPurchases, AdminRefunds, AdminRevenue, AdminSubscriptionsV3 } from "./billing";
import { AdminAnnouncements, AdminAuditV3, AdminDashboard, AdminFlags, AdminIncidents, AdminIntegrationsV3, AdminJobs, AdminSeoV3, AdminSupport, AdminUsage } from "./ops";

type Badges = { openReports: number; pendingCreators: number; openTickets: number; openIncidents: number; pendingEvents: number; pendingVenues: number; pendingAge: number; pendingPayouts: number };
type Item = [slug: string, label: string, badge?: keyof Badges];
type Section = { icon: LucideIcon; name: string; tab: string; blurb: string; groups: { label: string; items: Item[] }[] };

export const SECTIONS: Section[] = [
  { name: "Dashboard", icon: LayoutDashboard, tab: "Dashboard", blurb: "Operations at a glance", groups: [{ label: "", items: [["", "Operations overview"]] }] },
  { name: "User Management", icon: Users, tab: "Users", blurb: "Accounts and staff", groups: [{ label: "Users", items: [["users", "User directory"], ["staff", "Staff & roles"]] }] },
  {
    name: "Trust & Safety", icon: ShieldCheck, tab: "Safety", blurb: "Reports, approvals and restrictions",
    groups: [
      { label: "Moderation", items: [["queue", "Unified queue (all stores)"], ["moderation", "Social reports: act", "openReports"], ["blocks", "Blocks"]] },
      { label: "Verification", items: [["creators", "Creator approvals", "pendingCreators"], ["age", "Age verification", "pendingAge"]] },
      { label: "Dating", items: [["dating", "Dating safety reports"]] },
    ],
  },
  {
    name: "Content", icon: CalendarDays, tab: "Content", blurb: "Listings, communities and posts",
    groups: [
      { label: "Discovery", items: [["events", "Events", "pendingEvents"], ["venues", "Venues", "pendingVenues"], ["organizers", "Organizers"], ["nightlife", "Nightlife"], ["categories", "Categories"]] },
      { label: "Social", items: [["communities", "Communities"], ["posts", "Posts"], ["comments", "Comments"], ["outings", "Outings"]] },
    ],
  },
  {
    name: "Data", icon: Database, tab: "Data", blurb: "Sources, imports and background jobs",
    groups: [
      { label: "Sources", items: [["sources", "Data sources"], ["imports", "Import runs & failures"], ["duplicates", "Dedup candidates"], ["geo", "Countries & cities"]] },
      { label: "Jobs", items: [["jobs", "Refresh job & SerpApi"]] },
    ],
  },
  {
    name: "Billing", icon: CreditCard, tab: "Billing", blurb: "Stripe (live) and creator revenue",
    groups: [
      { label: "Catalogue", items: [["plans", "Plans & prices"], ["subscriptions", "Subscriptions"]] },
      { label: "Money", items: [["purchases", "Purchases"], ["refunds", "Refunds"], ["revenue", "Revenue"], ["payouts", "Payouts", "pendingPayouts"]] },
    ],
  },
  { name: "Customer Support", icon: LifeBuoy, tab: "Support", blurb: "Tickets from the contact form", groups: [{ label: "Tickets", items: [["support", "Ticket queue", "openTickets"]] }] },
  {
    name: "Platform Configuration", icon: Settings, tab: "Platform", blurb: "Flags, integrations and health",
    groups: [
      { label: "Settings", items: [["flags", "Feature flags"], ["announcements", "Announcements"], ["integrations", "Integrations"], ["config", "Configuration"]] },
      { label: "Health", items: [["incidents", "Incidents", "openIncidents"], ["usage", "Usage & limits"], ["seo", "Google search"], ["analytics", "Analytics"]] },
    ],
  },
  { name: "Compliance & Audit", icon: ClipboardList, tab: "Compliance", blurb: "Who did what, and when", groups: [{ label: "Audit", items: [["audit", "Audit log"], ["security", "Security events"]] }] },
];


function Dating() {
  return (
    <section>
      <header className="mdp-page-head"><h1>Dating safety reports</h1></header>
      <Card pad>
        <p>Dating profiles, matches and safety reports (unmatch, block, harassment) live in the dating service, which has its own database and admin.</p>
        <p className="mdp-muted">Reports about social content (posts, comments, profiles, events, communities) are in Review queue.</p>
        <Button variant="primary" href="/dating/admin">Open dating admin</Button>
      </Card>
    </section>
  );
}

function Screen({ mod }: { mod: string }) {
  switch (mod) {
    case "": return <AdminDashboard />;
    case "users": return <AdminUsers />;
    case "staff": return <AdminStaff />;
    case "queue": return <AdminQueue />;
    case "moderation": case "reports": return <AdminModeration />;
    case "blocks": return <AdminBlocks />;
    case "creators": return <AdminCreators />;
    case "age": return <AdminAge />;
    case "dating": case "matches": return <Dating />;
    case "events": return <AdminEvents />;
    case "venues": return <AdminVenues />;
    case "organizers": return <AdminOrganizers />;
    case "nightlife": return <AdminNightlife />;
    case "categories": return <AdminCategories />;
    case "communities": return <AdminCommunitiesV3 />;
    case "posts": case "content": return <AdminPosts />;
    case "comments": return <AdminComments />;
    case "outings": return <AdminOutings />;
    case "sources": case "imports": case "duplicates": case "geo": return <AdminSources route={`/admin/${mod}`} />;
    case "jobs": return <AdminJobs />;
    case "plans": return <AdminPlans />;
    case "subscriptions": return <AdminSubscriptionsV3 />;
    case "purchases": case "payments": case "transactions": return <AdminPurchases />;
    case "refunds": return <AdminRefunds />;
    case "revenue": return <AdminRevenue />;
    case "payouts": return <AdminPayouts />;
    case "support": return <AdminSupport />;
    case "flags": return <AdminFlags />;
    case "announcements": return <AdminAnnouncements />;
    case "integrations": return <AdminIntegrationsV3 />;
    case "config": return <AdminConfig />;
    case "incidents": return <AdminIncidents />;
    case "usage": return <AdminUsage />;
    case "seo": return <AdminSeoV3 />;
    case "analytics": return <AdminAnalytics />;
    case "audit": return <AdminAuditV3 />;
    case "security": return <AdminAuditV3 security />;
  }
  return <Card><EmptyState title="Unknown admin screen" action={{ label: "Back to dashboard", href: "/admin" }} /></Card>;
}

const ALIAS: Record<string, string> = { reports: "moderation", matches: "dating", payments: "purchases", transactions: "purchases", content: "posts" };

export default function AdminConsole({ route }: { route: string }) {
  const raw = route.split("/").filter(Boolean)[1] ?? "";
  const mod = ALIAS[raw] ?? raw;
  const section = SECTIONS.find((s) => s.groups.some((g) => g.items.some((i) => i[0] === mod))) ?? SECTIONS[0];
  const [badges, setBadges] = useState<Partial<Badges>>({});
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    if (!navOpen) return;
    function closeMenu(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNavOpen(false);
        document.querySelector<HTMLButtonElement>(".adm-menu")?.focus();
      }
    }
    window.addEventListener("keydown", closeMenu);
    return () => window.removeEventListener("keydown", closeMenu);
  }, [navOpen]);
  useEffect(() => {
    Promise.all([
      api<{ queues: Badges }>("console/dashboard").then((d) => d.queues).catch(() => ({})),
      api<Badges>("admin-v2/overview").catch(() => ({})),
    ]).then(([a, b]) => setBadges({ ...b, ...a }));
  }, [route]);
  const count = (s: Section) => s.groups.flatMap((g) => g.items).reduce((n, i) => n + (i[2] ? (badges[i[2]] ?? 0) : 0), 0);
  return (
    <div className="adm-shell adm-v3">
      <a className="adm-skip" href="#adm-main">Skip to content</a>
      <header className="adm-top">
        <Button variant="icon" className="adm-menu" aria-label={navOpen ? "Close admin menu" : "Open admin menu"} aria-expanded={navOpen} aria-controls="adm-nav" onClick={() => setNavOpen(!navOpen)} icon={navOpen ? <X size={20} /> : <Menu size={20} />} />
        <Link className="adm-brand" href="/admin">
          <span className="adm-brand__mark" aria-hidden="true"><ShieldCheck size={20} /></span>
          <span className="adm-brand-text">Meet-Date-Party <span>Staff</span></span>
        </Link>
        <nav className="adm-tabs" aria-label="Console sections">
          {SECTIONS.map((s) => {
            const n = count(s);
            const first = s.groups[0].items[0][0];
            return (
              <a key={s.tab} title={s.name} href={`/admin${first ? "/" + first : ""}`} aria-current={s === section ? "page" : undefined}>
                <s.icon size={22} aria-hidden="true" /><span className="adm-tab-label">{s.tab}</span>{n > 0 && <span className="adm-count" aria-label={`${n} pending`}>{n}</span>}
              </a>
            );
          })}
        </nav>
        <div className="adm-top-tools">
          <ThemeToggle />
          <Button size="sm" href="/" icon={<ArrowLeft size={16} />}>Site</Button>
        </div>
      </header>
      <nav id="adm-nav" className={`adm-nav ${navOpen ? "adm-open" : ""}`} aria-label={`${section.name} screens`}>
        <div className="adm-nav-section">
          <strong>{section.name}</strong>
          <span className="mdp-muted">{section.blurb}</span>
        </div>
        {section.groups.map((g) => (
          <div key={g.label || "main"} className="adm-nav-group">
            {g.label && <h2>{g.label}</h2>}
            <ul>
              {g.items.map(([slug, label, badge]) => {
                const n = badge ? (badges[badge] ?? 0) : 0;
                const href = `/admin${slug ? "/" + slug : ""}`;
                return (
                  <li key={slug || "home"}>
                    <a href={href} aria-current={mod === slug ? "page" : undefined}>
                      <span className="mdp-ico" aria-hidden="true"><section.icon size={18} /></span>
                      <span>{label}</span>
                      {n > 0 && <span className="adm-count" aria-label={`${n} pending`}>{n}</span>}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <main id="adm-main" className="adm-main" tabIndex={-1}>
        <Screen mod={mod} />
      </main>
    </div>
  );
}
