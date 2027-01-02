"use client";
// Authorization: the page checks the ADMIN role before rendering; every console/admin-v2 API re-checks it.
// Shared services: src/lib/admin/* (also used by Slack /mdp). Slack link-code panel: ./slack-link.tsx.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Bell,
  Menu,
  ShieldCheck,
  Search,
  Newspaper,
  ChartColumn,
  UserCog,
  LayoutDashboard,
  Users,
  CalendarDays,
  Database,
  CreditCard,
  Settings,
  ClipboardList,
  type LucideIcon,
} from "lucide-react";
import { AdminSide, SIDE_MODULES } from "./side";
import { Avatar, Button, Card, EmptyState, Modal, ThemeToggle } from "@/components/ui";
import { api } from "@/lib/client";
import { canChange, canOpen } from "@/lib/admin/screens";
import { Filter, Empty, StaffPerms } from "./kit";
import { AdminSources } from "./sources";
import { AdminWebPosts } from "./web-posts";
import { AdminEvents, AdminNightlife, AdminOrganizers, AdminVenues } from "./listings";
import { AdminAge, AdminModeration, AdminPayouts } from "./trust";
import { AdminAnalytics, AdminCategories, AdminConfig } from "./insights";
import { AdminStaff, AdminUsers } from "./people";
import { AdminDatingSafety } from "./dating-safety";
import { AdminQueue } from "./queue";
import { AdminBlocks, AdminComments, AdminCommunitiesV3, AdminCreators, AdminOutings, AdminPosts } from "./content";
import { AdminPlans, AdminPurchases, AdminRefunds, AdminRevenue, AdminSubscriptionsV3 } from "./billing";
import { BrandLogo } from "@/components/ui/brand-logo";
import {
  AdminAnnouncements,
  AdminAuditV3,
  AdminDashboard,
  AdminFlags,
  AdminIncidents,
  AdminIntegrationsV3,
  AdminJobs,
  AdminSeoV3,
  AdminSupport,
  AdminUsage,
} from "./ops";

type Badges = {
  openReports: number;
  pendingCreators: number;
  openTickets: number;
  openIncidents: number;
  pendingEvents: number;
  pendingVenues: number;
  pendingAge: number;
  pendingPayouts: number;
};
type Item = [slug: string, label: string, badge?: keyof Badges];
type Section = { name: string; icon: LucideIcon; accent: string; items: Item[] };

export const SECTIONS: Section[] = [
  { name: "Overview", icon: LayoutDashboard, accent: "blue", items: [["", "Overview"]] },
  { name: "Moderation queue", icon: ClipboardList, accent: "red", items: [["queue", "Moderation queue", "openReports"]] },
  {
    name: "Reports and trust",
    icon: ShieldCheck,
    accent: "purple",
    items: [
      ["moderation", "Social reports"],
      ["blocks", "Blocks"],
      ["creators", "Creator approvals", "pendingCreators"],
      ["age", "Age verification", "pendingAge"],
      ["dating", "Dating safety"],
    ],
  },
  { name: "People", icon: Users, accent: "green", items: [["users", "People"]] },
  {
    name: "Content",
    icon: Newspaper,
    accent: "orange",
    items: [
      ["posts", "Posts"],
      ["comments", "Comments"],
      ["communities", "Communities"],
      ["outings", "Outings"],
    ],
  },
  {
    name: "Listings and venues",
    icon: CalendarDays,
    accent: "teal",
    items: [
      ["events", "Events", "pendingEvents"],
      ["venues", "Venues", "pendingVenues"],
      ["organizers", "Organizers"],
      ["nightlife", "Nightlife"],
      ["categories", "Categories"],
    ],
  },
  {
    name: "Sources and imports",
    icon: Database,
    accent: "pink",
    items: [
      ["sources", "Data sources"],
      ["imports", "Import runs and failures"],
      ["duplicates", "Possible duplicates"],
      ["geo", "Countries and cities"],
      ["web", "From around the web"],
      ["jobs", "Refresh jobs and search usage"],
    ],
  },
  {
    name: "Insights",
    icon: ChartColumn,
    accent: "blue",
    items: [
      ["analytics", "Analytics"],
      ["usage", "Usage and limits"],
      ["seo", "Search visibility"],
    ],
  },
  {
    name: "Operations",
    icon: Settings,
    accent: "amber",
    items: [
      ["support", "Support tickets", "openTickets"],
      ["incidents", "Incidents", "openIncidents"],
      ["flags", "Feature flags"],
      ["announcements", "Announcements"],
      ["integrations", "Integrations"],
      ["config", "Configuration"],
      ["audit", "Audit log"],
      ["security", "Security events"],
    ],
  },
  {
    name: "Billing",
    icon: CreditCard,
    accent: "purple",
    items: [
      ["plans", "Plans and prices"],
      ["subscriptions", "Subscriptions"],
      ["purchases", "Purchases"],
      ["refunds", "Refunds"],
      ["revenue", "Revenue"],
      ["payouts", "Payouts", "pendingPayouts"],
    ],
  },
  { name: "Staff", icon: UserCog, accent: "teal", items: [["staff", "Staff and roles"]] },
];

const href = (slug: string) => (slug ? "/admin/" + slug : "/admin");
const TAB_LABELS: Record<string, string> = { "": "Home", queue: "Queue", users: "People", posts: "Content" };

/** The menu for one role: screens it may not open are left out, and a section without screens disappears. */
export function sectionsFor(permissions: readonly string[]) {
  return SECTIONS.map((s) => ({ ...s, items: s.items.filter(([slug]) => canOpen(permissions, slug)) })).filter((s) => s.items.length > 0);
}

function Screen({ mod }: { mod: string }) {
  switch (mod) {
    case "":
      return <AdminDashboard />;
    case "users":
      return <AdminUsers />;
    case "staff":
      return <AdminStaff />;
    case "queue":
      return <AdminQueue />;
    case "moderation":
    case "reports":
      return <AdminModeration />;
    case "blocks":
      return <AdminBlocks />;
    case "creators":
      return <AdminCreators />;
    case "age":
      return <AdminAge />;
    case "dating":
    case "matches":
      return <AdminDatingSafety />;
    case "events":
      return <AdminEvents />;
    case "venues":
      return <AdminVenues />;
    case "organizers":
      return <AdminOrganizers />;
    case "nightlife":
      return <AdminNightlife />;
    case "categories":
      return <AdminCategories />;
    case "communities":
      return <AdminCommunitiesV3 />;
    case "posts":
    case "content":
      return <AdminPosts />;
    case "comments":
      return <AdminComments />;
    case "outings":
      return <AdminOutings />;
    case "sources":
    case "imports":
    case "duplicates":
    case "geo":
      return <AdminSources route={`/admin/${mod}`} />;
    case "web":
      return <AdminWebPosts />;
    case "jobs":
      return <AdminJobs />;
    case "plans":
      return <AdminPlans />;
    case "subscriptions":
      return <AdminSubscriptionsV3 />;
    case "purchases":
    case "payments":
    case "transactions":
      return <AdminPurchases />;
    case "refunds":
      return <AdminRefunds />;
    case "revenue":
      return <AdminRevenue />;
    case "payouts":
      return <AdminPayouts />;
    case "support":
      return <AdminSupport />;
    case "flags":
      return <AdminFlags />;
    case "announcements":
      return <AdminAnnouncements />;
    case "integrations":
      return <AdminIntegrationsV3 />;
    case "config":
      return <AdminConfig />;
    case "incidents":
      return <AdminIncidents />;
    case "usage":
      return <AdminUsage />;
    case "seo":
      return <AdminSeoV3 />;
    case "analytics":
      return <AdminAnalytics />;
    case "audit":
      return <AdminAuditV3 />;
    case "security":
      return <AdminAuditV3 security />;
  }
  return (
    <Card pad>
      <Empty title="This screen does not exist">
        <p>The address may be mistyped or out of date. Choose Explore everything to find a screen by name.</p>
        <Button variant="primary" href="/admin">
          Back to overview
        </Button>
      </Empty>
    </Card>
  );
}

const ALIAS: Record<string, string> = {
  reports: "moderation",
  matches: "dating",
  payments: "purchases",
  transactions: "purchases",
  content: "posts",
};

export type StaffMember = { id: string; name: string; avatarId: string | null; tier: string | null; permissions: string[] };

export default function AdminConsole({ route, staff }: { route: string; staff: StaffMember }) {
  const raw = route.split("/").filter(Boolean)[1] ?? "";
  const mod = ALIAS[raw] ?? raw;
  const allowed = canOpen(staff.permissions, mod);
  const sections = sectionsFor(staff.permissions);
  const tabs = sections.filter((s) => s.items[0][0] in TAB_LABELS);
  const section = sections.find((s) => s.items.some(([slug]) => slug === mod)) ?? (allowed ? sections[0] : undefined);
  const showContextRail = mod === "" || SIDE_MODULES.has(mod);
  const [badges, setBadges] = useState<Partial<Badges>>({});
  const [panel, setPanel] = useState<"More" | "Search" | "Account" | null>(null);
  const searchable = ([
    ["users", "People", AdminUsers],
    ["posts", "Posts", AdminPosts],
    ["events", "Events", AdminEvents],
    ["venues", "Venues", AdminVenues],
  ] as const).filter(([slug]) => canOpen(staff.permissions, slug));
  const searchLabel = searchable.map(([, label]) => label).join(", ");
  const [scope, setScope] = useState("all");
  const [query, setQuery] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([
      api<{ queues: Badges }>("console/dashboard")
        .then((d) => d.queues)
        .catch(() => ({})),
      api<Badges>("admin-v2/overview").catch(() => ({})),
    ]).then(([a, b]) => live && setBadges({ ...b, ...a }));
    return () => {
      live = false;
    };
  }, [route]);
  // Phones scroll the section tabs sideways: bring the open page's tab into view.
  useEffect(() => {
    const tab = document.querySelector<HTMLElement>('.adm-subnav [aria-current="page"]');
    const nav = tab?.parentElement;
    if (tab && nav) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [mod]);
  const [filter, setFilter] = useState("");
  const navigation = (
    <nav className="adm-nav" aria-label="All sections">
      {sections.map((s) => {
        const n = s.items.reduce((total, [, , key]) => total + (key ? (badges[key] ?? 0) : 0), 0);
        return (
          <a key={s.name} className={`adm-accent-${s.accent}`} href={href(s.items[0][0])} aria-current={s === section ? "location" : undefined}>
            <span>
              <s.icon size={20} />
            </span>
            {s.name}
            {n > 0 && <b className="adm-count">{n}</b>}
          </a>
        );
      })}
    </nav>
  );
  return (
    <StaffPerms value={staff}>
    <div className="adm-shell">
      <a className="adm-skip" href="#adm-main">
        Skip to content
      </a>
      <header className="adm-top">
        <div className="adm-start">
          <Link className="adm-brand" href="/admin">
            <BrandLogo /> Admin
          </Link>
          {searchable.length > 0 && <button className="adm-round adm-find" aria-label={`Search admin: ${searchLabel}`} onClick={() => setPanel("Search")}>
            <Search size={20} />
            <span>Search admin</span>
          </button>}
        </div>
        <nav className="adm-tabs" aria-label="Shortcuts">
          {tabs.map((s) => (
            <a key={s.name} className={`adm-accent-${s.accent}`} href={href(s.items[0][0])} aria-label={TAB_LABELS[s.items[0][0]]} title={s.name} aria-current={s === section ? "location" : undefined}>
              <s.icon size={24} />
              <span>{TAB_LABELS[s.items[0][0]]}</span>
            </a>
          ))}
          <button onClick={() => setPanel("More")} aria-current={!section || !tabs.includes(section) ? "location" : undefined}>
            <Menu size={24} />
            More
          </button>
        </nav>
        <div className="adm-tools">
          <span className="adm-theme-btn">
            <ThemeToggle />
          </span>
          {canOpen(staff.permissions, "queue") && <Link
            className="adm-round"
            href="/admin/queue"
            title="Open social and legacy reports"
            aria-label={`Moderation queue. Open social and legacy reports: ${badges.openReports ?? "unavailable"}`}
          >
            <Bell size={20} />
            {badges.openReports != null && badges.openReports > 0 && <b className="adm-count">{badges.openReports}</b>}
          </Link>}
          <button className="adm-round" onClick={() => setPanel("Account")}>
            <span className="adm-sr">Staff account</span>
            <span aria-hidden="true">
              <Avatar user={staff} />
            </span>
          </button>
        </div>
      </header>
      <aside className="adm-rail">
        <Button onClick={() => setPanel("More")}>Explore everything</Button>
        {navigation}
      </aside>
      <main id="adm-main" className="adm-main" tabIndex={-1}>
        {section && section.items.length > 1 && (
          <nav className={`adm-subnav adm-accent-${section.accent}`} aria-label={section.name}>
            {section.items.map(([slug, label, key]) => (
              <a key={slug} href={href(slug)} aria-current={slug === mod ? "page" : undefined}>
                {label}
                {key && !!badges[key] && <b className="adm-count">{badges[key]}</b>}
              </a>
            ))}
          </nav>
        )}
        <div className={showContextRail ? "adm-body adm-body--side" : "adm-body"}>
          <div className="adm-content">
            {allowed && !mod && <FirstSteps key={staff.id} staff={staff} explore={() => setPanel("More")} />}
            {allowed && !canChange(staff.permissions, mod) && (
              <p className="adm-note">Your role can look at this page but not change it.</p>
            )}
            {allowed ? <Screen key={mod} mod={mod} /> : <NotYourRole />}
          </div>
          {showContextRail && (
            <AdminSide
              work={sections.flatMap((s) => s.items)
                .filter(([, , key]) => key)
                .map(([slug, label, key]) => ({ href: href(slug), label, count: badges[key!] }))}
            />
          )}
        </div>
        <footer className="adm-footer">
          <Link className="adm-footer__brand" href="/site" prefetch={false}>Meet-Date-Party</Link>
          <nav aria-label="Admin help and legal">
            <Link href="/about" prefetch={false}>About</Link>
            <Link href="/safety" prefetch={false}>Safety</Link>
            <Link href="/terms" prefetch={false}>Terms</Link>
            <Link href="/privacy" prefetch={false}>Privacy</Link>
            <Link href="/contact" prefetch={false}>Help and contact</Link>
          </nav>
        </footer>
      </main>
      {panel && (
        <Modal open onClose={() => { setPanel(null); setFilter(""); }} title={panel === "More" ? "Explore everything" : panel}>
          {panel === "More" ? (
            <Directory sections={sections} mod={mod} filter={filter} setFilter={setFilter} />
          ) : panel === "Account" ? (
            <div className="adm-actions">
              <strong>{staff.name}</strong>
              <ThemeToggle />
              <Button href="/site">Open the public site</Button>
            </div>
          ) : (
            <div className="adm-results">
              <form
                className="adm-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  setQuery(String(new FormData(e.currentTarget).get("q")).trim());
                }}
              >
                <input
                  data-autofocus=""
                  name="q"
                  pattern=".*\S.*"
                  title="Enter a search term with at least one non-space character."
                  maxLength={100}
                  aria-label={searchLabel}
                  placeholder={searchLabel}
                  type="search"
                  defaultValue={query}
                  required
                />
                <Button type="submit" variant="primary">
                  Search
                </Button>
              </form>
              {query && (
                <div key={query}>
                  {searchable.length > 1 && <Filter
                    label="Show results"
                    value={scope}
                    onChange={setScope}
                    options={[["all", "All"], ...searchable.map(([slug, label]) => [slug, label] as const)]}
                  />}
                  {searchable.map(([slug, , Results]) => (
                    <div key={slug} hidden={scope !== "all" && scope !== slug}>
                      <Results query={query} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
    </StaffPerms>
  );
}

function NotYourRole() {
  return (
    <Card pad>
      <EmptyState art="lock" title="Not part of your role" headingLevel={1}>
        <p>This section is for administrators. An owner can change your access in Staff and roles.</p>
        <Button variant="primary" href="/admin">
          Back to overview
        </Button>
      </EmptyState>
    </Card>
  );
}

export function Directory({ sections, mod, filter, setFilter }: {
  sections: Section[];
  mod: string;
  filter: string;
  setFilter: (value: string) => void;
}) {
  const matches = sections.map(({ name, items }) => ({
    name,
    items: items.filter(([, label]) => (name + " " + label).toLowerCase().includes(filter.trim().toLowerCase())),
  })).filter(({ items }) => items.length);
  return (
    <nav className="adm-directory" aria-label="All sections">
      <label>
        Find a screen
        <input type="search" data-autofocus="" value={filter} onChange={(event) => setFilter(event.target.value)} />
      </label>
      {!matches.length && <p role="status">No screens match. Try a shorter name or clear the search.</p>}
      {matches.map(({ name, items }) => (
        <section key={name}>
          <h3>{name}</h3>
          {items.map(([slug, label]) => (
            <a key={slug} href={href(slug)} aria-current={slug === mod ? "page" : undefined}>{label}</a>
          ))}
        </section>
      ))}
    </nav>
  );
}

function FirstSteps({ staff, explore }: { staff: StaffMember; explore: () => void }) {
  const key = "staff:firstSteps:" + staff.id;
  const [visible, setVisible] = useState(true);
  const dismissed = useSyncExternalStore(
    subscribeToStorage,
    () => {
      try { return !!localStorage.getItem(key); } catch { return false; }
    },
    () => false,
  );
  if (!visible || dismissed) return null;
  const steps: [string, string | null][] = canOpen(staff.permissions, "queue")
    ? [["Open the moderation queue", "queue"], ["Read the evidence", null], ["Decide and write why", null]]
    : [["Look at the overview", null], ["Pick a section", null], ["Use Explore everything", null]];
  return (
    <section className="adm-steps adm-accent-red" aria-labelledby="adm-steps-title">
      <div className="adm-steps__top">
        <h2 id="adm-steps-title">First steps</h2>
        <div className="adm-actions">
          <Button onClick={explore}>Explore everything</Button>
          <Button onClick={() => {
            setVisible(false);
            try { localStorage.setItem(key, "dismissed"); } catch { /* Dismiss for this visit. */ }
          }}>Dismiss tips</Button>
        </div>
      </div>
      <ol>
        {steps.map(([label, slug], i) => (
          <li key={label}>
            {slug ? (
              <Link href={href(slug)}><span className="adm-steps__n" aria-hidden="true">{i + 1}</span>{label}</Link>
            ) : (
              <span><span className="adm-steps__n" aria-hidden="true">{i + 1}</span>{label}</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function subscribeToStorage(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}
