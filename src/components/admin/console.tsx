"use client";
// Administration console (PART 9, 24 modules). Owned by the creator-admin agent. The legacy console keeps
// /admin, /admin/users, /admin/creators, /admin/reports, /admin/content and /admin/transactions; this console
// serves the rest and links to both. Sources/imports/duplicates/geo panels come from ./sources.tsx (Data agent).
// Authorization: the page checks the ADMIN role before rendering, and every admin-v2 API re-checks it server-side.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Menu, ShieldCheck, X } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { api } from "@/lib/client";
import { AdminSources } from "./sources";
import { AdminCommunities, AdminEvents, AdminNightlife, AdminOrganizers, AdminVenues } from "./listings";
import { AdminAge, AdminModeration, AdminPayments, AdminPayouts, AdminSubscriptions } from "./trust";
import { AdminAnalytics, AdminAudit, AdminCategories, AdminConfig, AdminSeo } from "./insights";
import { AdminIntegrations } from "./integrations";

type NavItem = { href: string; label: string; legacy?: boolean; badge?: keyof Overview };
type Overview = { pendingEvents: number; pendingVenues: number; openReports: number; pendingAge: number; pendingPayouts: number; unverifiedOrganizers: number };

export const ADMIN_NAV: { group: string; items: NavItem[] }[] = [
  { group: "People", items: [
    { href: "/admin", label: "Dashboard", legacy: true },
    { href: "/admin/users", label: "Users", legacy: true },
    { href: "/admin/dating", label: "Dating" },
    { href: "/admin/matches", label: "Matches & reports" },
    { href: "/admin/age", label: "Age verification", badge: "pendingAge" },
  ] },
  { group: "Creators", items: [
    { href: "/admin/creators", label: "Creators", legacy: true },
    { href: "/admin/subscriptions", label: "Subscriptions" },
    { href: "/admin/payments", label: "Payments" },
    { href: "/admin/payouts", label: "Payouts", badge: "pendingPayouts" },
    { href: "/admin/transactions", label: "Legacy transactions", legacy: true },
  ] },
  { group: "Discovery", items: [
    { href: "/admin/events", label: "Events", badge: "pendingEvents" },
    { href: "/admin/organizers", label: "Organizers", badge: "unverifiedOrganizers" },
    { href: "/admin/venues", label: "Venues", badge: "pendingVenues" },
    { href: "/admin/nightlife", label: "Nightlife" },
    { href: "/admin/communities", label: "Communities" },
  ] },
  { group: "Data", items: [
    { href: "/admin/sources", label: "Data sources" },
    { href: "/admin/imports", label: "Import jobs" },
    { href: "/admin/duplicates", label: "Duplicates" },
    { href: "/admin/geo", label: "Countries & cities" },
  ] },
  { group: "Trust & safety", items: [
    { href: "/admin/moderation", label: "Content moderation", badge: "openReports" },
    { href: "/admin/reports", label: "Legacy post reports", legacy: true },
    { href: "/admin/content", label: "Legacy content", legacy: true },
  ] },
  { group: "Platform", items: [
    { href: "/admin/analytics", label: "Analytics" },
    { href: "/admin/seo", label: "SEO" },
    { href: "/admin/categories", label: "Categories" },
    { href: "/admin/config", label: "Configuration" },
    { href: "/admin/integrations", label: "Integrations" },
    { href: "/admin/audit", label: "Audit log" },
  ] },
];

function DatingLink({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <header className="mdp-page-head"><h1>{title}</h1></header>
      <Card pad>
        <p>{text}</p>
        <p className="mdp-muted">The dating service runs on its own database and has its own administration, so its data is not mirrored here.</p>
        <Button variant="primary" href="/dating/admin">Open dating admin</Button>
      </Card>
    </section>
  );
}

function Module({ route }: { route: string }) {
  const mod = route.split("/").filter(Boolean)[1] ?? "";
  switch (mod) {
    case "dating": return <DatingLink title="Dating" text="Profiles, discovery settings and dating safety tools are managed in the dating admin." />;
    case "matches": return <DatingLink title="Matches & reports" text="Matches and dating reports (unmatch, block, harassment) are reviewed in the dating admin. Social-platform reports are in Content moderation." />;
    case "subscriptions": return <AdminSubscriptions />;
    case "events": return <AdminEvents />;
    case "organizers": return <AdminOrganizers />;
    case "venues": return <AdminVenues />;
    case "nightlife": return <AdminNightlife />;
    case "communities": return <AdminCommunities />;
    case "sources": case "imports": case "duplicates": case "geo": return <AdminSources route={route} />;
    case "moderation": return <AdminModeration />;
    case "age": return <AdminAge />;
    case "payments": return <AdminPayments />;
    case "payouts": return <AdminPayouts />;
    case "analytics": return <AdminAnalytics />;
    case "seo": return <AdminSeo />;
    case "categories": return <AdminCategories />;
    case "config": return <AdminConfig />;
    case "audit": return <AdminAudit />;
    case "integrations": return <AdminIntegrations />;
  }
  return (
    <Card>
      <EmptyState title="Unknown admin module" action={{ label: "Back to dashboard", href: "/admin" }} />
    </Card>
  );
}

export default function AdminConsole({ route }: { route: string }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    api<Overview>("admin-v2/overview").then(setOverview).catch(() => setOverview(null));
  }, [route]);
  return (
    <div className="adm-shell">
      <a className="adm-skip" href="#adm-main">Skip to content</a>
      <header className="adm-top">
        <Button
          variant="icon"
          className="adm-menu"
          aria-label={navOpen ? "Close admin menu" : "Open admin menu"}
          aria-expanded={navOpen}
          aria-controls="adm-nav"
          onClick={() => setNavOpen(!navOpen)}
          icon={navOpen ? <X size={20} /> : <Menu size={20} />}
        />
        <Link className="adm-brand" href="/admin">
          <span className="adm-brand__mark" aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
          Meet-Date-Party <span>Admin</span>
        </Link>
        <Button size="sm" href="/" icon={<ArrowLeft size={16} />}>
          Back to site
        </Button>
      </header>
      <nav id="adm-nav" className={`adm-nav ${navOpen ? "adm-open" : ""}`} aria-label="Admin modules">
        {ADMIN_NAV.map((g) => (
          <div key={g.group} className="adm-nav-group">
            <h2>{g.group}</h2>
            <ul>
              {g.items.map((i) => {
                const n = i.badge && overview ? overview[i.badge] : 0;
                return (
                  <li key={i.href}>
                    <a href={i.href} aria-current={route === i.href ? "page" : undefined} className={i.legacy ? "adm-legacy" : undefined}>
                      <span>{i.label}</span>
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
        <Module route={route} />
      </main>
    </div>
  );
}
