"use client";
import { HeadArt } from "@/components/artwork/head-art";
import { RemoteImg } from "@/components/remote-img";
import { communityCover } from "@/lib/media/covers";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BriefcaseBusiness, Code2, Heart, Music2, Plane, Sparkles, Utensils, Trophy, Palette, UsersRound } from "lucide-react";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import { isActiveCommunity, isOfficial, memberText, showOfficialBadge } from "@/lib/official";
import { thingsToDoHref } from "@/lib/things-to-do";
import type { ModuleProps } from "../router";
import { useCity } from "../shell-widgets";
import { Empty, ErrorBox, Skeleton, label, useApi } from "../soc-ui";
import { type Community } from "./types";

const CATEGORY_ICONS = [UsersRound, Sparkles, Code2, BriefcaseBusiness, Music2, Plane, Heart, Utensils, Trophy, Palette];

export function CommunityCard({ c }: { c: Community }) {
  return (
    <Link className="mdp-tile" href={`/communities/${c.slug}`}>
      <div className="mdp-tile-media soc-comm-media" aria-hidden="true">
        <RemoteImg src={communityCover(c, isOfficial(c.owner)).src} width={640} height={360} sizes="(max-width: 600px) 100vw, 360px" />
      </div>
      <div className="mdp-tile-body">
        <span className="mdp-kicker">
          {label(c.category)} · {label(c.kind)}
        </span>
        <strong>{c.name}</strong>
        {showOfficialBadge(c) && <span className="mdp-badge soc-official-badge">Official</span>}
        <span className="mdp-muted">
          {memberText(c.memberCount)}
          {c.city ? ` · ${c.city.name}` : ""} ·{" "}
          {c.visibility === "PRIVATE" ? "Private" : "Public"}
        </span>
        {c.myStatus && (
          <span className="mdp-badge soc-mine-badge">
            {c.myStatus === "PENDING"
              ? "Request pending"
              : label(c.myRole ?? "member")}
          </span>
        )}
      </div>
    </Link>
  );
}

export function Discover({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const [category, setCategory] = useState(""),
    [kind, setKind] = useState(""),
    [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [anywhere, setAnywhere] = useState(false),
    [showAll, setShowAll] = useState(false);
  // Read ?category= and ?q= after mount: `window` does not exist during server rendering.
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from the URL on mount */
    setCategory(initial.get("category") ?? "");
    setSearch(initial.get("q") ?? "");
    setQ(initial.get("q") ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const params = new URLSearchParams();
  if (city && !anywhere) params.set("city", city.slug);
  if (category) params.set("category", category);
  if (kind) params.set("kind", kind);
  if (q) params.set("q", q);
  const { data, error, loading, reload } = useApi<{ items: Community[] }>(
    `communities?${params}`,
  );
  const communities = data?.items ?? [];
  const lively = communities.filter((c) => isActiveCommunity(c) || c.myStatus);
  const popular = [...(lively.length ? lively : communities)].sort((a, b) => b.memberCount - a.memberCount).slice(0, 4);
  const popularIds = new Set(popular.map((c) => c.id));
  const rest = communities.filter((c) => !popularIds.has(c.id));
  // Quiet communities (few members, nothing coming up) wait behind "Show all" unless nothing else is listed.
  const quiet = rest.filter((c) => !isActiveCommunity(c) && !c.myStatus);
  const hideQuiet = !showAll && quiet.length > 0 && quiet.length < communities.length;
  const moreCommunities = hideQuiet ? rest.filter((c) => !quiet.includes(c)) : rest;
  return (
    <div className="soc-page">
      <header className="mdp-page-head">
        <div>
          <span className="mdp-kicker">Communities</span>
          <h1>Find your people{city && !anywhere ? ` in ${city.name}` : ""}</h1>
        </div>
        <div className="soc-row">
          {me && (
            <Link className="mdp-btn" href="/groups">
              My groups
            </Link>
          )}
          <Link className="mdp-btn mdp-primary" href="/communities/new">
            Create community
          </Link>
        </div>
        <HeadArt name="people" priority />
      </header>
      <form
        className="soc-row soc-search"
        role="search"
        aria-label="Communities"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(search.trim());
        }}
      >
        <label className="soc-sr" htmlFor="comm-q">
          Search communities
        </label>
        <input
          id="comm-q"
          className="soc-input soc-grow"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search communities"
        />
        <button className="mdp-btn">Search</button>
        <label className="soc-check">
          <input
            type="checkbox"
            checked={anywhere}
            onChange={(e) => setAnywhere(e.target.checked)}
          />{" "}
          All cities
        </label>
      </form>
      <div className="mdp-chips" role="group" aria-label="Category">
        <button
          type="button"
          className="mdp-chip"
          aria-pressed={!category}
          onClick={() => setCategory("")}
        >
          All
        </button>
        {COMMUNITY_CATEGORIES.map((c, i) => {
          const Icon = CATEGORY_ICONS[i % CATEGORY_ICONS.length];
          return (
          <button
            type="button"
            key={c}
            className="mdp-chip"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            <span className={`soc-category-icon soc-category-icon-${i % 10}`} aria-hidden="true"><Icon size={15} /></span>{label(c)}
          </button>
          );
        })}
      </div>
      <div className="mdp-chips" role="group" aria-label="Type">
        {["", "GROUP", "COMMUNITY", "PROFESSIONAL"].map((k) => (
          <button
            type="button"
            key={k || "any"}
            className="mdp-chip"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {k ? label(k) : "Any type"}
          </button>
        ))}
      </div>
      <section className="soc-category-panel" aria-labelledby="comm-categories-title">
        <div className="soc-section-title"><h2 id="comm-categories-title">Browse by interest</h2><span>Choose a category to filter communities</span></div>
        <div className="soc-category-grid">
          {COMMUNITY_CATEGORIES.map((c, i) => {
            const Icon = CATEGORY_ICONS[i % CATEGORY_ICONS.length];
            return <button type="button" className={`soc-category-card soc-category-card-${i % 10}`} key={c} onClick={() => setCategory(c)} aria-pressed={category === c}><span><Icon size={20} /></span><b>{label(c)}</b></button>;
          })}
        </div>
      </section>
      {loading ? (
        <Skeleton />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <Empty title="No communities match yet">
          {city && !anywhere ? <><Link href={thingsToDoHref(city.slug)}>See what&apos;s on in {city.name}</Link>, or </> : null}
          Communities are created by members.{" "}
          <Link href="/communities/new">Start the first one</Link>
          {!anywhere && city ? " or search all cities." : "."}
        </Empty>
      ) : (
        <>
          <section className="soc-community-section" aria-labelledby="comm-popular-title">
            <div className="soc-section-title"><h2 id="comm-popular-title">Popular communities{city && !anywhere ? ` in ${city.name}` : ""}</h2><span>Sorted by current member count</span></div>
            <div className="mdp-grid">{popular.map((c) => <CommunityCard key={c.id} c={c} />)}</div>
          </section>
          {moreCommunities.length > 0 && <section className="soc-community-section" aria-labelledby="comm-more-title"><h2 id="comm-more-title">More communities</h2><div className="mdp-grid">{moreCommunities.map((c) => <CommunityCard key={c.id} c={c} />)}</div></section>}
          {hideQuiet && <div className="soc-row"><button type="button" className="mdp-btn" onClick={() => setShowAll(true)}>Show all communities ({quiet.length} more)</button></div>}
          <aside className="soc-start-community"><div><span className="mdp-kicker">Make it happen</span><h2>Start a community of your own</h2><p>Bring people together around a shared interest, city or project.</p><Link className="mdp-btn mdp-primary" href="/communities/new">Create a community</Link></div><div className="soc-start-community-art" aria-hidden="true"><span>✦</span><span>♥</span><span>●</span><span>✦</span></div></aside>
        </>
      )}
    </div>
  );
}
