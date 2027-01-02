import { RelatedGuides } from "@/components/related-guides";
import { landingFaqJsonLd } from "@/lib/landing-faq";
import { AdminConsole, AuthScreen, DiscoveryExperience, Experience, Landing, StaffLogin, StaffVerify, Welcome } from "@/components/lazy-entries";
import { STAFF_SESSION_HOURS, staffSessionFresh } from "@/lib/admin/staff-session";
import { loginRedirect, safeNextPath, welcomeDestination } from "@/lib/login-redirect";
import { oauthErrorMessage } from "@/lib/auth-messages";
import { CONSOLE_SCREENS } from "@/lib/admin/routes";
import { permissionsOf, staffTier } from "@/lib/admin/permissions";
import { headers } from "next/headers";
import { hostOnly, DEFAULT_ADMIN_HOST } from "@/lib/discovery/admin-host";
import { viewer, pendingViewer } from "@/lib/security";
import { enabledProviders as builtinProviders } from "@/lib/oauth";
import { workosActive, workosProviders } from "@/lib/workos";
// Sign-in buttons: WorkOS AuthKit providers, or the direct OAuth apps when AUTH_PROVIDER=builtin.
const enabledProviders = () => (workosActive() ? workosProviders() : builtinProviders());
import { db } from "@/lib/db";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { PublicBar } from "@/components/public-bar";
import { breadcrumbJsonLd, clip, jsonLd, loadCity, NOINDEX_FOLLOW, pageMeta } from "@/lib/seo";
import { landingCounts } from "@/lib/things-to-do-server";
import { archiveHref } from "@/lib/event-archive";
import { SeoSummary } from "@/components/seo-summary";
import { discoveryMetadata, loadEvent, MISSING, NOINDEX, removedEventTarget, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
const NON_ENTITY_EVENT = new Set(["new", "import", "tickets", "calendar", "favorites"]);
import { prefetchCreatorPage, prefetchDiscovery } from "@/lib/discovery/prefetch-server";
import { isKnownDiscoveryPath } from "@/lib/discovery/known-paths";
import { LandingLive } from "@/components/onboarding/landing-live";
import { OutingPreviewPage } from "@/components/outing-preview/outing-preview";
import { loadOutingPreview, outingWhen } from "@/lib/outing-preview";
import { GoTogetherLanding } from "@/components/go-together/landing";
import { splitRef } from "@/lib/invites";
import { inviterByCode } from "@/lib/invites-server";
// The screens below are separate chunks (lazy-entries.tsx, discovery/router.tsx) and Next does not link a nested lazy
// chunk's stylesheet in the server HTML: the page painted unstyled first and jumped (CLS 0.37). Their layout styles
// are therefore part of this route.
import "@/app/public-pages.css";
import "@/app/landing.css";
import "@/app/discovery-discover.css";
import "@/app/detail-pages.css";
import "@/components/hubs/hubs.css";
import "@/components/onboarding/onboarding.css";
import "@/components/suggestions.css";
import "@/components/pages/pages.css";
import "@/components/account/account.css";
import "@/components/everything/everything.css";
import "@/components/people/people.css";
export const dynamic = "force-dynamic";
const sharedOuting = (segments: string[]) =>
  segments[0] === "outings" && segments.length === 2 && segments[1] !== "new" ? loadOutingPreview(segments[1]).catch(() => null) : null;
/** The creator behind /<username>, or null. Asked for the title and again for the page. */
const creatorPage = cache((username: string) =>
  db.creatorProfile.findFirst({
    where: { user: { username, suspended: false, role: { in: ["CREATOR", "ADMIN"] } } },
    select: { id: true },
  }),
);
const isCreatorPath = (segments: string[]) =>
  segments.length === 1 || (segments.length === 2 && ["posts", "media"].includes(segments[1]));
const publicRoutes = new Set([
  "/",
  "/about",
  "/creators",
  "/terms",
  "/privacy",
  "/login",
  "/register",
  "/verify-email",
]);
const subscriberRoutes = new Set([
  "/home",
  "/feed",
  "/explore",
  "/notifications",
  "/messages",
  "/subscriptions",
  "/bookmarks",
  "/settings",
]);
const creatorRoutes = new Set([
  "/creator/dashboard",
  "/creator/posts",
  "/creator/posts/new",
  "/creator/subscribers",
  "/creator/earnings",
  "/creator/analytics",
  "/creator/messages",
  "/creator/settings",
]);
// Discovery platform routes (ADR-004). Browsing is public (SEO); acting requires sign-in.
const discoveryPublic = new Set(["discover", "events", "nightlife", "venues", "communities", "organizers", "artists", "cities", "videos", "everything", "people"]);
const discoveryPrivate = new Set(["go-together", "outings", "saved", "groups", "chats", "networking", "invite"]);
const privateLeaf = new Set(["new", "import", "manage", "edit", "check-in"]);
// New administration modules (PART 9). Existing /admin, /admin/users ... stay on the legacy console.
const adminModules = new Set([
  "dating", "matches", "subscriptions", "events", "organizers", "venues", "nightlife", "communities", "sources",
  "imports", "duplicates", "moderation", "age", "payments", "payouts", "analytics", "seo", "geo", "categories",
  "config", "audit", "integrations",
]);
const noindexRoutes = new Set(["/login", "/register", "/verify-email", "/complete-profile", "/welcome"]);
// Per-route metadata (SEO): real titles for public discovery pages, noindex for private, auth and admin pages.
// Page titles for app routes that have no entity-specific metadata (LIVE-007). Layout adds "| Meet-Date-Party".
const ROUTE_TITLES: Record<string, string> = {
  login: "Log in",
  register: "Create your account",
  "verify-email": "Verify your email",
  welcome: "Welcome",
  creators: "Creators to follow",
  home: "Home",
  feed: "Feed",
  explore: "Creators to follow",
  search: "Search",
  notifications: "Notifications",
  messages: "Messages",
  subscriptions: "Subscriptions",
  bookmarks: "Saved",
  settings: "Settings",
  discover: "Discover",
  events: "Events",
  nightlife: "Nightlife",
  venues: "Venues",
  communities: "Communities",
  cities: "Cities",
  "go-together": "Go together",
  outings: "Outing",
  invite: "Invite friends",
  admin: "Admin",
  creator: "Creator studio",
  networking: "Networking",
  groups: "Groups",
  chats: "Chats",
  saved: "Saved",
  everything: "Explore everything",
  people: "Meet people",
};
// Creator studio sections get their own tab title, e.g. "Earnings · Creator studio".
const CREATOR_TITLES: Record<string, string> = {
  dashboard: "Overview", analytics: "Analytics", earnings: "Earnings", messages: "Messages",
  posts: "Posts", settings: "Settings", subscribers: "Subscribers",
};
// Staff console sections, named as in its navigation, e.g. "People · Admin".
const ADMIN_TITLES: Record<string, string> = {
  queue: "Moderation queue", moderation: "Reports and trust", users: "People", posts: "Content",
  events: "Listings and venues", venues: "Venues", sources: "Sources and imports", imports: "Import runs",
  analytics: "Insights", support: "Operations", plans: "Billing", staff: "Staff", creators: "Creator approvals",
  incidents: "Incidents", age: "Age verification", payouts: "Payouts", audit: "Audit log", flags: "Feature flags",
};
export async function generateMetadata(props: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const meta = await routeMetadata(props);
  const segments = (await props.params).slug ?? [];
  const section = segments[0] === "creator" ? CREATOR_TITLES[segments[1] ?? ""] : undefined;
  const staff = segments[0] === "admin" ? ADMIN_TITLES[segments[1] ?? ""] : undefined;
  const fallback = section
    ? `${segments[2] === "new" ? "New post" : section} · Creator studio`
    : staff
      ? `${staff} · Admin`
      : ROUTE_TITLES[segments[0] ?? ""];
  return meta.title || !fallback ? meta : { ...meta, title: fallback };
}
async function routeMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const segments = (await params).slug ?? [];
  const route = "/" + segments.join("/");
  if (route === "/organizers" || route === "/artists") {
    const count = route === "/organizers" ? await db.organizer.count() : await db.artist.count();
    if (count === 0) return NOINDEX;
  }
  if (route === "/") {
    const cities = [...((await landingCounts().catch(() => null))?.values() ?? [])]
      .filter(c => c.week > 0).sort((a, b) => b.week - a.week);
    const total = cities.reduce((sum, c) => sum + c.week, 0);
    const description = cities.length
      ? clip(`${total} event${total === 1 ? "" : "s"} this week in ${cities.slice(0, 3).map(c => c.name).join(", ")} and more. Find concerts, nightlife and date ideas, and people to go with. Free.`, 158)
      : SITE_DESCRIPTION;
    return pageMeta({ absolute: `${SITE_NAME} | Local events and nightlife` }, description, "/", undefined, "website", "/og/site");
  }
  if (route === "/creators")
    return pageMeta("Creators to follow", "Artists, photographers, musicians and other creators on Meet-Date-Party. See their public posts and events, follow them for free, or start your own page.", route, undefined, "website", "/og/site");
  if (route === "/go-together")
    return pageMeta("Going to a concert alone? Find people to go with", "Going to a concert or event alone? Join an open outing or start one, meet the group at the event, and follow simple safety rules. Free, for adults 18 and over.", route, undefined, "website", "/og/go-together");
  if (route === "/login" || route === "/register")
    return {
      ...(route === "/login"
        ? pageMeta("Log in", "Log in to Meet-Date-Party with a code sent to your email. No password needed. New here? The same code creates your free account.", route, undefined, "website", "/og/site")
        : pageMeta("Join free", "Create a free Meet-Date-Party account with your email. Save events, join communities and find people to go out with. No password, no card.", route, undefined, "website", "/og/site")),
      ...NOINDEX_FOLLOW,
    };
  const shared = await sharedOuting(segments);
  if (shared)
    // Shared by link only: out of the index, but with a proper card for messengers.
    return {
      ...pageMeta(shared.title, clip(`${outingWhen(shared)} in ${shared.city.name}${shared.event ? `, for ${shared.event.title}` : ""}. Join free and ask to come along.`, 154), route, undefined, "website", `/og/outing/${shared.id}`),
      ...NOINDEX_FOLLOW,
    };
  if (
    segments[0] === "admin" ||
    noindexRoutes.has(route) ||
    subscriberRoutes.has(route) ||
    creatorRoutes.has(route) ||
    discoveryPrivate.has(segments[0]) ||
    segments.some((s) => privateLeaf.has(s))
  )
    return NOINDEX;
  if (discoveryPublic.has(segments[0])) {
    if (!isKnownDiscoveryPath(segments)) notFound();
    let meta: Awaited<ReturnType<typeof discoveryMetadata>>;
    try {
      meta = await discoveryMetadata(segments);
    } catch {
      return NOINDEX;
    }
    // Cleanup retains only the city for previously public event URLs.
    if (meta === MISSING) {
      const target = segments[0] === "events" && segments.length === 2 ? await removedEventTarget(segments[1]) : null;
      if (target) return {
        ...pageMeta("Event ended", "This event has ended. Browse upcoming events in the same city.", route, undefined, "website", "/og/site"),
        ...NOINDEX_FOLLOW,
      };
      notFound();
    }
    return meta ?? { alternates: { canonical: route } };
  }
  // Decided here as well as in the page, so a 404 gets the 404 title instead of "index, follow" and the home page's.
  if (!publicRoutes.has(route) && (!isCreatorPath(segments) || !(await creatorPage(segments[0]).catch(() => true)))) notFound();
  return NOINDEX;
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const segments = [...((await params).slug ?? [])];
  if (segments.length === 1 && segments[0] === "bookmarks") redirect("/saved?tab=posts");
  if (segments.length === 1 && segments[0] === "saved" && (await searchParams).tab === "posts") {
    segments[0] = "bookmarks";
  }
  const route = "/" + segments.join("/");
  if (segments[0] === "admin" && segments.length <= 2 && (!segments[1] || CONSOLE_SCREENS.has(segments[1]) || adminModules.has(segments[1]))) {
    const user = await viewer();
    if (!user) redirect("/login?next=" + encodeURIComponent(route));
    // Signed in but not staff: a real 404 status (CODE-021), not a 200 "Staff only" page; it also does not
    // confirm that the console exists.
    if (user.role !== "ADMIN" || user.suspended) notFound();
    // F054: a fresh emailed code is needed on top of the sign-in, at most every 12 hours.
    if (!(await staffSessionFresh())) return <StaffVerify hours={STAFF_SESSION_HOURS} />;
    return <AdminConsole route={route} staff={{ id: user.id, name: user.name, avatarId: user.avatarId, tier: staffTier(user), permissions: permissionsOf(user) }} />;
  }
  if (discoveryPublic.has(segments[0] ?? "") || discoveryPrivate.has(segments[0] ?? "")) {
    if (segments.length > 4 || !isKnownDiscoveryPath(segments)) notFound();
    // Do not reconstruct a deleted listing from the URL.
    if (segments[0] === "events" && segments.length === 2 && !NON_ENTITY_EVENT.has(segments[1]) && !(await loadEvent(segments[1]).catch(() => true))) {
      const target = await removedEventTarget(segments[1]);
      if (!target) notFound();
      const city = await loadCity(target.slice("/cities/".length));
      if (!city) notFound();
      return (
        <>
          <PublicBar active="events" signedIn={!!(await viewer())} />
          <main className="ttd-main" id="main-content">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
              "@context": "https://schema.org",
              ...breadcrumbJsonLd([[city.name, target], ["Event ended", route]]),
            }) }} />
            <h1>This event has ended</h1>
            <p><Link href={target}>Explore {city.name}</Link> · <Link href={archiveHref(city.slug)}>Upcoming events</Link></p>
            <ul>{city.events.slice(0, 6).map(e => (
              <li key={e.slug}><Link href={`/events/${e.slug}`}>{e.title}</Link></li>
            ))}</ul>
          </main>
        </>
      );
    }
    const needsUser = discoveryPrivate.has(segments[0]) || segments.some((s) => privateLeaf.has(s));
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) for (const x of Array.isArray(v) ? v : v == null ? [] : [v]) sp.append(k, x);
    const search = sp.toString();
    if (needsUser && !(await viewer())) {
      // A shared outing link opens a preview without people; everything else needs an account. The query is kept:
      // it can hold a prefilled plan (/go-together/new?event=) or an invite code.
      const shared = await sharedOuting(segments);
      if (shared) return <OutingPreviewPage outing={shared} />;
      if (route === "/go-together") return <GoTogetherLanding />;
      redirect(loginRedirect(route + (search ? `?${search}` : "")));
    }
    // Public pages render their first page of listings on the server (no post-hydration fetch before LCP).
    const initial = needsUser ? undefined : await prefetchDiscovery(segments, search);
    return (
      <>
        <DiscoveryExperience route={route} search={search} initial={initial}>
          {!needsUser && <RelatedGuides segments={segments} />}
        </DiscoveryExperience>
        {/* After the page, so "Skip to main content" stays the first thing a keyboard reaches. */}
        {needsUser ? null : <SeoSummary segments={segments} />}
      </>
    );
  }
  // Passwords were removed: recovery pages now lead to the code sign-in.
  if (route === "/forgot-password" || route === "/reset-password") redirect("/login");
  if (route === "/complete-profile") {
    const pending = await pendingViewer();
    if (!pending) redirect("/login");
    const rawNext = (await searchParams).next;
    const next = typeof rawNext === "string" ? safeNextPath(rawNext) ?? "/home" : "/home";
    if (pending.ageConfirmedAt) redirect(next);
    const inviter = await inviterByCode(splitRef(next).ref).catch(() => null);
    const pendingName = pending.name && pending.name !== pending.username ? pending.name : "";
    return (
      <AuthScreen
        route={route}
        pendingUsername={pending.username}
        pendingName={pendingName}
        initialNext={next}
        inviter={inviter && inviter.id !== pending.id ? inviter.name : undefined}
      />
    );
  }
  if (route === "/verify-email") {
    return <AuthScreen route={route} initialNext="/home" />;
  }
  if (route === "/welcome") {
    // First-run onboarding (city, interests, opt-ins) after sign-up; also reachable later from Home.
    const user = await viewer();
    if (!user) redirect("/login?next=/welcome");
    const next = (await searchParams).next;
    const target = welcomeDestination(typeof next === "string" ? next : undefined);
    const saved = await db.userProfile.findUnique({
      where: { userId: user.id },
      select: { interests: true, intents: true, showInGoTogether: true },
    });
    return <Welcome name={user.name} next={target} saved={saved} />;
  }
  if (route === "/login" || route === "/register") {
    const sp = await searchParams;
    const rawNext = sp.next;
    const rawErr = sp.error;
    // Admin host: staff-branded code sign-in, and `next` stays inside the console (default "/").
    const h = await headers();
    if (hostOnly(h.get("x-forwarded-host") || h.get("host")) === hostOnly(process.env.ADMIN_HOST || DEFAULT_ADMIN_HOST)) {
      const next = typeof rawNext === "string" && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\") && rawNext !== "/home" ? rawNext : "/";
      if (await viewer()) redirect(next);
      return <StaffLogin next={next} />;
    }
    const safeNext = typeof rawNext === "string" ? safeNextPath(rawNext) ?? "/home" : "/home";
    // Already signed in: skip the sign-in form and continue to the requested page.
    if (await viewer()) redirect(safeNext);
    const initialError = typeof rawErr === "string" ? oauthErrorMessage(`?error=${encodeURIComponent(rawErr)}`) : "";
    return (
      <AuthScreen
        route={route}
        oauthProviders={enabledProviders()}
        initialNext={safeNext}
        initialError={initialError}
      />
    );
  }
  const isProtected =
    subscriberRoutes.has(route) ||
    creatorRoutes.has(route);
  if (isProtected) {
    const user = await viewer();
    if (!user) redirect(loginRedirect(route));
    if (
      creatorRoutes.has(route) &&
      // Posting is for every member; the rest of the studio is for people with a creator page.
      !["/creator/settings", "/creator/posts", "/creator/posts/new"].includes(route) &&
      user.role !== "CREATOR" &&
      user.role !== "ADMIN"
    )
      redirect("/creator/settings");
  } else if (!publicRoutes.has(route)) {
    if (!isCreatorPath(segments) || !(await creatorPage(segments[0]))) notFound();
  }
  if (route === "/") {
    // Signed-in visitors go straight to their feed; everyone else gets the sign-in landing page.
    if (await viewer()) redirect("/home");
    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(landingFaqJsonLd()) }} />
        <Landing oauthProviders={enabledProviders()}>
          <LandingLive />
        </Landing>
        <SeoSummary segments={[]} />
      </>
    );
  }
  const initial = isProtected ? undefined : await prefetchCreatorPage(route);
  return <>
    {route === "/creators" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
      "@context": "https://schema.org", ...breadcrumbJsonLd([["Creators", route]]),
    }) }} />}
    <Experience route={route} initial={initial} />
  </>;
}
