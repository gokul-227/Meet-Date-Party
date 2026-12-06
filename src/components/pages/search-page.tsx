"use client";
/* Creator covers are authenticated no-store media; skip next/image caching. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, CalendarDays, Search, Store, UserRound, UsersRound } from "lucide-react";
import type { Creator } from "@/lib/types";
import { useApi } from "../discovery/soc-ui";
import { Avatar, Card, EmptyState, ErrorState, ListSkeleton } from "../ui";
import "./pages.css";

type Named = { id: string; name: string; href: string; city: { name: string } | null };
type Results = {
  q: string;
  total: number;
  results: {
    events?: { id: string; title: string; slug: string; startsAt: string; venueName?: string | null; city?: { name: string } | null }[];
    venues?: (Named & { categoryLabel: string; address: string; adultOnly: boolean })[];
    communities?: (Named & { category: string; memberCount: number })[];
    people?: { id: string; name: string; username: string; avatarId: string | null; headline: string; city: { name: string } | null; isCreator: boolean; href: string }[];
  };
};

const day = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * /search (CODE-009): one box that searches creators (client-side, from the creator list) and people, events,
 * places and communities (the existing `search` API, the same one /discover/search uses). "See all" deep-links
 * into /discover/search for the full, filterable list.
 */
export function SearchPage({ creators, loading }: { creators: Creator[]; loading: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  // Keep the URL in sync while typing (debounced) so results are shareable and Back works.
  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() !== q.trim()) router.replace(text.trim() ? `${pathname}?q=${encodeURIComponent(text.trim())}` : pathname);
    }, 350);
    return () => clearTimeout(t);
  }, [text, q, pathname, router]);
  const needle = q.trim().toLowerCase();
  const ready = needle.length >= 2;
  const res = useApi<Results>(ready ? `search?q=${encodeURIComponent(q.trim())}&type=all` : null);
  const people = creators
    .filter((c) => ready && (c.name + " " + c.username + " " + c.category + " " + c.bio).toLowerCase().includes(needle))
    .slice(0, 6);
  const r = res.data?.results;
  const all = (type: string) => `/discover/search?q=${encodeURIComponent(q.trim())}&type=${type}`;
  const count = people.length + (res.data?.total ?? 0);
  const section = (id: string, title: string, icon: React.ReactNode, n: number, more: string | null, body: React.ReactNode) =>
    n > 0 && (
      <Card pad className="pg-results" key={id}>
        <div className="pg-results__head">
          <h2 id={"sr-" + id}>
            {icon} {title}
          </h2>
          {more && <Link href={more}>See all</Link>}
        </div>
        <ul className="pg-results__list" aria-labelledby={"sr-" + id}>
          {body}
        </ul>
      </Card>
    );
  return (
    <div className="pg-stack">
      <Card pad className="pg-head">
        <div className="pg-head__row">
          <span className="pg-head__icon" aria-hidden="true">
            <Search size={22} />
          </span>
          <div>
            <h1>Search</h1>
            <p>Creators, people, events, places and communities in one place.</p>
          </div>
        </div>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            router.replace(text.trim() ? `${pathname}?q=${encodeURIComponent(text.trim())}` : pathname);
          }}
        >
          <label className="pg-search">
            <Search size={18} aria-hidden="true" />
            <span className="pg-sr">Search</span>
            <input type="search" name="q" placeholder="Try “techno”, “Berlin” or a name" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        </form>
      </Card>
      {!ready ? (
        <Card>
          <EmptyState icon={<Search size={28} />} title="What are you looking for?" action={{ label: "Browse creators", href: "/creators" }}>
            Type at least 2 characters. Search covers creators, people who chose to be discoverable, and public events, places and communities.
          </EmptyState>
        </Card>
      ) : res.error && !res.data ? (
        <Card>
          <ErrorState title="Search is not available right now" onRetry={res.reload}>
            {res.error}
          </ErrorState>
        </Card>
      ) : (res.loading && !res.data) || (loading && !creators.length) ? (
        <Card pad aria-busy="true">
          <ListSkeleton rows={4} />
        </Card>
      ) : count === 0 ? (
        <Card>
          <EmptyState icon={<Search size={28} />} title={`No results for “${q.trim()}”`} action={{ label: "Browse events", href: "/events" }}>
            Check the spelling or try a broader word.
          </EmptyState>
        </Card>
      ) : (
        <>
          <p className="pg-results__count" role="status">
            {count} result{count === 1 ? "" : "s"} for “{q.trim()}”
          </p>
          {section("creators", "Creators", <BadgeCheck size={18} aria-hidden="true" />, people.length, "/creators?q=" + encodeURIComponent(q.trim()),
            people.map((c) => (
              <li key={c.id}>
                <Link href={"/" + c.username}>
                  <Avatar user={c} size={40} />
                  <span>
                    <strong>{c.name}</strong>
                    <small>@{c.username} · {c.category}</small>
                  </span>
                </Link>
              </li>
            )),
          )}
          {section("people", "People", <UserRound size={18} aria-hidden="true" />, r?.people?.length ?? 0, all("people"),
            r?.people?.slice(0, 6).map((p) => (
              <li key={p.id}>
                <Link href={p.href}>
                  <Avatar user={p} size={40} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{["@" + p.username, p.headline, p.city?.name].filter(Boolean).join(" · ")}</small>
                  </span>
                </Link>
              </li>
            )),
          )}
          {section("events", "Events", <CalendarDays size={18} aria-hidden="true" />, r?.events?.length ?? 0, all("events"),
            r?.events?.slice(0, 6).map((e) => (
              <li key={e.id}>
                <Link href={"/events/" + e.slug}>
                  <span className="pg-results__icon" aria-hidden="true"><CalendarDays size={18} /></span>
                  <span>
                    <strong>{e.title}</strong>
                    <small>{[day(e.startsAt), e.venueName, e.city?.name].filter(Boolean).join(" · ")}</small>
                  </span>
                </Link>
              </li>
            )),
          )}
          {section("venues", "Places", <Store size={18} aria-hidden="true" />, r?.venues?.length ?? 0, all("venues"),
            r?.venues?.slice(0, 6).map((v) => (
              <li key={v.id}>
                <Link href={v.href}>
                  <span className="pg-results__icon" aria-hidden="true"><Store size={18} /></span>
                  <span>
                    <strong>{v.name}{v.adultOnly ? " · 18+" : ""}</strong>
                    <small>{[v.categoryLabel, v.address, v.city?.name].filter(Boolean).join(" · ")}</small>
                  </span>
                </Link>
              </li>
            )),
          )}
          {section("communities", "Communities", <UsersRound size={18} aria-hidden="true" />, r?.communities?.length ?? 0, all("communities"),
            r?.communities?.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link href={c.href}>
                  <span className="pg-results__icon" aria-hidden="true"><UsersRound size={18} /></span>
                  <span>
                    <strong>{c.name}</strong>
                    <small>{[c.category, `${c.memberCount} members`, c.city?.name].filter(Boolean).join(" · ")}</small>
                  </span>
                </Link>
              </li>
            )),
          )}
          <p className="pg-results__more">
            Looking for organizers, artists or cities? <Link href={all("all")}>Open full search</Link>
          </p>
        </>
      )}
    </div>
  );
}
