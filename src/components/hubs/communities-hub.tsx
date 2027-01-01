"use client";
import { HeadArt } from "@/components/artwork/head-art";
import "./hubs.css";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brain, BriefcaseBusiness, Building2, CalendarDays, Code2, Globe2, Heart, MessagesSquare, Music2, Palette, Plane, Plus, Search, Sparkles, Trophy, UsersRound, Utensils } from "lucide-react";
import { SocialShell, type SocialUser } from "@/components/social-shell";
import { EmptyState, ErrorState } from "@/components/ui";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import { isActiveCommunity, showOfficialBadge } from "@/lib/official";
import { POPULAR_CITIES, thingsToDoHref } from "@/lib/things-to-do";
import { categoryStyle } from "@/lib/category-palette";
import { TopicArt } from "@/components/artwork/scenes";
import { RemoteImg } from "@/components/remote-img";
import { communityCoverCategory, photoCoverPath } from "@/lib/media/covers";

import { nextQuery } from "@/components/public/kit";
import type { CityChoice } from "@/components/discovery/shell-widgets";
import {
  COMMUNITY_KINDS,
  HUB_COMMUNITIES_PAGE_SIZE,
  communityInitials,
  honestMemberCountText,
  hubLabel,
  type HubCommunitiesPage,
  type HubCommunity,
} from "@/lib/hubs/communities-logic";

function CommunityHubCard({ c }: { c: HubCommunity }) {
  const cs = categoryStyle(c.category);
  const Icon = CATEGORY_ICONS[c.category.toUpperCase()] ?? Sparkles;
  const photo = photoCoverPath(communityCoverCategory(c.category), c.slug);
  return (
    <Link
      className="hub-comm-card"
      href={`/communities/${c.slug}`}
      style={{ "--cat": cs.color, "--cat-grad": cs.gradient } as React.CSSProperties}
    >
      <div className="hub-comm-banner" aria-hidden="true">
        {/* No cover of its own: a mood photo, else the category's drawing on its colour; never an empty band. */}
        <span className="hub-comm-banner__cover">
          {photo ? <RemoteImg src={photo} fill sizes="(max-width: 600px) 100vw, 420px" /> : <TopicArt topic={c.category.toUpperCase()} />}
        </span>
        <span className="hub-comm-banner__pill">
          <Icon size={13} /> {hubLabel(c.category)}
        </span>
        {showOfficialBadge(c) && <span className="hub-comm-banner__official">Official</span>}
      </div>
      <div className="hub-comm-top">
        <div className="hub-comm-avatar" aria-hidden="true">
          {communityInitials(c.name)}
        </div>
        <div className="hub-comm-info">
          <span className="hub-comm-name">{c.name}</span>
          <span className="hub-comm-sub">
            {hubLabel(c.kind)}
            {c.city ? ` · ${c.city.name}` : ""}
          </span>
        </div>
      </div>
      {c.description && <p className="hub-comm-desc">{c.description}</p>}
      <div className="hub-comm-footer">
        <strong>{honestMemberCountText(c.memberCount)}</strong>
        <span aria-hidden="true">·</span>
        <span>{c.visibility === "PRIVATE" ? "Private" : "Public"}</span>
        {c.ownerOnly && <span className="hub-badge hub-badge--warn">Only visible to you</span>}
        {c.myStatus && (
          <span className="hub-badge hub-badge--brand">
            {c.myStatus === "PENDING" ? "Request pending" : hubLabel(c.myRole ?? "member")}
          </span>
        )}
      </div>
    </Link>
  );
}

export function CommunitiesHubSkeleton() {
  return (
    <div className="hub-page" role="status" aria-busy="true" aria-label="Loading communities">
      <div className="hub-skel-card">
        <div className="hub-skel-lines">
          <div className="hub-skel-line" style={{ width: "36%", height: 20 }} />
          <div className="hub-skel-line" style={{ width: "62%" }} />
        </div>
      </div>
      <div className="hub-skel-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="hub-skel-card hub-skel-card--tall">
            <div style={{ display: "flex", gap: 12, width: "100%", alignItems: "center" }}>
              <div className="hub-skel-box" style={{ width: 48, height: 48, flexShrink: 0 }} />
              <div className="hub-skel-lines">
                <div className="hub-skel-line" style={{ width: "68%" }} />
                <div className="hub-skel-line" style={{ width: "46%" }} />
              </div>
            </div>
            <div className="hub-skel-line" style={{ width: "92%" }} />
            <div className="hub-skel-line" style={{ width: "54%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

type QueryState = {
  city: CityChoice | null;
  anywhere: boolean;
  category: string;
  kind: string;
  q: string;
};

const CATEGORY_ICONS: Record<string, typeof UsersRound> = {
  SOCIAL: UsersRound,
  STARTUP: BriefcaseBusiness,
  AI: Brain,
  DEVELOPER: Code2,
  CORPORATE: Building2,
  NIGHTLIFE: Music2,
  MUSIC: Music2,
  TRAVEL: Plane,
  DATING: Heart,
  FOOD: Utensils,
  SPORTS: Trophy,
  ARTS: Palette,
  OTHER: Sparkles,
};

export function CommunitiesHub({
  user,
  initialCity,
  initialPage,
  initialCategory = "",
  initialKind = "",
  initialQuery = "",
  initialAnywhere = false,
  loadError = "",
}: {
  user: SocialUser | null;
  initialCity: CityChoice | null;
  initialPage: HubCommunitiesPage;
  initialCategory?: string;
  initialKind?: string;
  initialQuery?: string;
  initialAnywhere?: boolean;
  loadError?: string;
}) {
  const router = useRouter();
  const [city, setCity] = useState<CityChoice | null>(initialCity);
  const [anywhere, setAnywhere] = useState(initialAnywhere);
  const [category, setCategory] = useState(initialCategory);
  const [kind, setKind] = useState(initialKind);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery);

  const [page, setPage] = useState<HubCommunitiesPage>(initialPage);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(loadError);
  const [moreError, setMoreError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const buildParams = useCallback((state: QueryState, offset: number) => {
    const sp = new URLSearchParams();
    if (state.city && !state.anywhere) sp.set("city", state.city.slug);
    if (state.city) sp.set("preferCity", state.city.slug);
    if (state.category) sp.set("category", state.category);
    if (state.kind) sp.set("kind", state.kind);
    if (state.q) sp.set("q", state.q);
    sp.set("offset", String(offset));
    sp.set("limit", String(HUB_COMMUNITIES_PAGE_SIZE));
    return sp;
  }, []);

  const fetchCommunities = useCallback(
    async (state: QueryState, offset: number, append: boolean) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      if (append) {
        setLoadingMore(true);
        setMoreError("");
      } else {
        setLoading(true);
        setError("");
        setMoreError("");
      }
      try {
        const res = await fetch(`/api/hubs/communities?${buildParams(state, offset)}`, {
          signal: ctrl.signal,
          cache: "no-store",
        });
        const data = (await res.json()) as HubCommunitiesPage & { error?: string };
        if (!res.ok) throw new Error(data.error || "Could not load communities.");
        setPage((prev) =>
          append
            ? {
                items: [
                  ...prev.items,
                  ...data.items.filter((item) => !prev.items.some((existing) => existing.id === item.id)),
                ],
                total: data.total,
                hasMore: data.hasMore,
                nextOffset: data.nextOffset,
              }
            : data,
        );
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        const message = (err as Error).message || "Could not load communities right now.";
        if (append) setMoreError(message);
        else setError(message);
      } finally {
        if (abortRef.current === ctrl) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [buildParams],
  );

  // Sync live when the visitor picks another city (left column, menu or page header).
  useEffect(() => {
    const onCity = (e: Event) => {
      const next = (e as CustomEvent<CityChoice>).detail;
      if (!next?.slug) return;
      setCity(next);
      setAnywhere(false);
      void fetchCommunities({ city: next, anywhere: false, category, kind, q }, 0, false);
    };
    window.addEventListener("mdp:city", onCity);
    return () => {
      window.removeEventListener("mdp:city", onCity);
      abortRef.current?.abort();
    };
  }, [category, kind, q, fetchCommunities]);

  const applyFilters = (patch: Partial<QueryState>) => {
    setShowAll(false);
    const next: QueryState = { city, anywhere, category, kind, q, ...patch };
    setCity(next.city);
    setAnywhere(next.anywhere);
    setCategory(next.category);
    setKind(next.kind);
    setQ(next.q);
    void fetchCommunities(next, 0, false);
  };

  const hasFilters = Boolean(category || kind || q);
  const scopedToCity = Boolean(city && !anywhere);
  const remaining = Math.max(page.total - page.items.length, 0);
  // Communities with members or upcoming events lead; quiet ones wait behind "Show all" (all shown when none is active).
  const active = page.items.filter((c) => isActiveCommunity(c) || c.ownerOnly || c.myStatus);
  const collapsed = !showAll && active.length > 0 && active.length < page.items.length;
  const shown = collapsed ? active : page.items;

  return (
    <SocialShell user={user} activeRoute="/communities">
      <div className="hub-page hub-page--with-rail">
        <div className="hub-main-col">
          <header className="hub-head hub-head--art">
            <div className="hub-head__copy">
              <span className="hub-kicker">Communities</span>
              <h1>{scopedToCity && city ? `Communities in ${city.name}` : "Find your people"}</h1>
              <p>Join local meetups, clubs and founder circles that share your interests, or start your own group for free.</p>
              <div className="hub-head__actions">
                {user && (
                  <Link className="hub-btn" href="/groups">
                    My groups
                  </Link>
                )}
                <Link className="hub-btn hub-btn--primary hub-create" href="/communities/new">
                  <Plus size={18} aria-hidden="true" /> Create community
                </Link>
              </div>
            </div>
            <HeadArt name="people" priority />
          </header>

          <div className="hub-controls">
            <form
              className="hub-search-row"
              role="search"
              aria-label="Communities"
              onSubmit={(e) => {
                e.preventDefault();
                applyFilters({ q: searchInput.trim() });
              }}
            >
              <div className="hub-search-field">
                <span className="hub-search-field__icon" aria-hidden="true">
                  <Search size={18} />
                </span>
                <label className="sr-only" htmlFor="hub-comm-q">
                  Search communities
                </label>
                <input
                  id="hub-comm-q"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search communities"
                />
              </div>
              <button type="submit" className="hub-btn hub-btn--primary">
                Search
              </button>
              {city && (
                <label className="hub-toggle">
                  <input
                    type="checkbox"
                    checked={anywhere}
                    onChange={(e) => applyFilters({ anywhere: e.target.checked })}
                  />
                  All cities
                </label>
              )}
            </form>

            <div className="hub-chips" role="group" aria-label="Category">
              <button
                type="button"
                className="hub-chip"
                aria-pressed={!category}
                onClick={() => applyFilters({ category: "" })}
              >
                All
              </button>
              {COMMUNITY_CATEGORIES.map((c) => {
                const Icon = CATEGORY_ICONS[c] ?? Sparkles;
                return (
                  <button
                    type="button"
                    key={c}
                    className="hub-chip"
                    aria-pressed={category === c}
                    onClick={() => applyFilters({ category: c })}
                  >
                    <span
                      className="hub-chip-icon"
                      aria-hidden="true"
                      style={{ "--cat": categoryStyle(c).color, "--cat-dark": categoryStyle(c).colorDark, "--cat-soft": categoryStyle(c).soft, "--cat-soft-dark": categoryStyle(c).softDark } as React.CSSProperties}
                    >
                      <Icon size={14} />
                    </span>
                    {hubLabel(c)}
                  </button>
                );
              })}
            </div>

            <div className="hub-chips" role="group" aria-label="Type">
              <button type="button" className="hub-chip" aria-pressed={!kind} onClick={() => applyFilters({ kind: "" })}>
                Any type
              </button>
              {COMMUNITY_KINDS.map((k) => (
                <button
                  type="button"
                  key={k}
                  className="hub-chip"
                  aria-pressed={kind === k}
                  onClick={() => applyFilters({ kind: k })}
                >
                  {hubLabel(k)}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="hub-skel-grid" role="status" aria-busy="true" aria-label="Updating communities">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="hub-skel-card hub-skel-card--tall">
                  <div style={{ display: "flex", gap: 12, width: "100%", alignItems: "center" }}>
                    <div className="hub-skel-box" style={{ width: 48, height: 48, flexShrink: 0 }} />
                    <div className="hub-skel-lines">
                      <div className="hub-skel-line" style={{ width: "68%" }} />
                      <div className="hub-skel-line" style={{ width: "46%" }} />
                    </div>
                  </div>
                  <div className="hub-skel-line" style={{ width: "92%" }} />
                  <div className="hub-skel-line" style={{ width: "54%" }} />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="hub-state-card">
              <ErrorState
                title="Could not load communities"
                onRetry={() => {
                  if (loadError && !hasFilters) router.refresh();
                  void fetchCommunities({ city, anywhere, category, kind, q }, 0, false);
                }}
              >
                {error}
              </ErrorState>
            </div>
          ) : page.items.length === 0 ? (
            <div className="hub-state-card">
              {scopedToCity && city && !hasFilters ? (
                <EmptyState
                  icon={<UsersRound size={28} aria-hidden="true" />}
                  title="No communities in your city yet — start one"
                  action={{ label: "Start a community", href: "/communities/new" }}
                  actions={
                    <>
                      <button type="button" className="hub-btn" onClick={() => applyFilters({ anywhere: true })}>
                        Browse all cities
                      </button>
                      <Link className="hub-btn" href={thingsToDoHref(city.slug)}>
                        Events in {city.name}
                      </Link>
                    </>
                  }
                >
                  There are no active communities in {city.name} yet. Be the first to bring people together here.
                </EmptyState>
              ) : hasFilters ? (
                <EmptyState
                  icon={<UsersRound size={28} aria-hidden="true" />}
                  title="No communities match your filters"
                  action={{
                    label: "Clear filters",
                    onClick: () => {
                      setSearchInput("");
                      applyFilters({ category: "", kind: "", q: "" });
                    },
                  }}
                  actions={
                    scopedToCity ? (
                      <button type="button" className="hub-btn" onClick={() => applyFilters({ anywhere: true })}>
                        Search all cities
                      </button>
                    ) : undefined
                  }
                >
                  Try fewer filters or start a new community for this topic.
                </EmptyState>
              ) : (
                <EmptyState
                  icon={<UsersRound size={28} aria-hidden="true" />}
                  title="No communities in your city yet — start one"
                  action={{ label: "Start a community", href: "/communities/new" }}
                >
                  Communities are built by members. Create the first one to kick things off.
                </EmptyState>
              )}
            </div>
          ) : (
            <>
              <div className="hub-meta-bar">
                <span>
                  Showing {shown.length} of {page.total} {page.total === 1 ? "community" : "communities"}
                </span>
                {scopedToCity && city && (
                  <button type="button" className="soc-link" onClick={() => applyFilters({ anywhere: true })}>
                    Browse all cities
                  </button>
                )}
              </div>
              <div className="hub-comm-grid">
                {shown.map((c) => (
                  <CommunityHubCard key={c.id} c={c} />
                ))}
              </div>
              {collapsed ? (
                <div className="hub-more">
                  <button type="button" className="hub-btn" onClick={() => setShowAll(true)}>
                    Show all communities ({page.total - shown.length} more)
                  </button>
                </div>
              ) : (page.hasMore || moreError) && (
                <div className="hub-more">
                  {moreError && (
                    <p className="mdp-error" role="alert" style={{ margin: 0 }}>
                      {moreError}
                    </p>
                  )}
                  {page.hasMore && (
                    <button
                      type="button"
                      className="hub-btn"
                      disabled={loadingMore}
                      onClick={() => void fetchCommunities({ city, anywhere, category, kind, q }, page.nextOffset, true)}
                    >
                      {loadingMore ? "Loading…" : `Show more (${remaining} left)`}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <aside className="hub-right-rail" aria-label="Explore more">
          {!user && (
            <section className="hub-rail-card hub-rail-join">
              <h3>Join free to take part</h3>
              <p>Post, chat and get invited to meetups. No password needed.</p>
              <Link className="hub-btn hub-btn--primary" rel="nofollow" href={`/register${nextQuery("/communities")}`}>
                Join free
              </Link>
              <Link className="hub-btn" href={`/login${nextQuery("/communities")}`}>
                Log in
              </Link>
            </section>
          )}
          <div className="hub-rail-promo">
            <h3>Build a local scene</h3>
            <p>Launch a group in seconds — public or private, completely free.</p>
            <Link className="hub-btn hub-btn--white" href="/communities/new">
              Start a community
            </Link>
          </div>

          <section className="hub-rail-card">
            <h3>Explore more</h3>
            <nav className="hub-rail-links" aria-label="Shortcuts">
              <Link href="/events">
                <span className="hub-rail-ico">
                  <CalendarDays size={16} aria-hidden="true" />
                </span>
                <span>Upcoming events</span>
              </Link>
              <Link href="/nightlife">
                <span className="hub-rail-ico">
                  <Music2 size={16} aria-hidden="true" />
                </span>
                <span>Nightlife &amp; clubs</span>
              </Link>
              <Link href="/dating/discover">
                <span className="hub-rail-ico">
                  <Heart size={16} aria-hidden="true" />
                </span>
                <span>Dating</span>
              </Link>
              <Link href="/chats">
                <span className="hub-rail-ico">
                  <MessagesSquare size={16} aria-hidden="true" />
                </span>
                <span>Group chats</span>
              </Link>
              <Link href="/cities">
                <span className="hub-rail-ico">
                  <Globe2 size={16} aria-hidden="true" />
                </span>
                <span>Browse cities</span>
              </Link>
            </nav>
          </section>

          <section className="hub-rail-card">
            <h3>How communities work</h3>
            <ol className="hub-rail-steps">
              <li>Find a group by city, topic or name.</li>
              <li>Join a public group, or ask to join a private one.</li>
              <li>Talk, plan meetups and go out together.</li>
            </ol>
          </section>

          <section className="hub-rail-card">
            <h3>Popular cities</h3>
            <div className="hub-rail-cities">
              {POPULAR_CITIES.slice(0, 8).map(([slug, name]) => (
                <Link key={slug} href={`/communities?city=${slug}`} className="hub-rail-city">
                  {name}
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </SocialShell>
  );
}
