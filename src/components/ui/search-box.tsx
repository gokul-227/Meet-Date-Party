"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type RefObject } from "react";
import { api } from "@/lib/client";

// Suggestions cover the four public groups only: fewer queries per keystroke pause, and people are
// found on the full results page (signed-in only).
const groups = ["events", "venues", "communities", "cities"] as const;
const labels: Record<(typeof groups)[number], string> = {
  events: "Events",
  venues: "Places",
  communities: "Communities",
  cities: "Cities",
};
const POPUP_ID = "mdp-search-suggestions";
type Hit = { id: string; href: string | null; name?: string; title?: string };
type Matches = { results: Partial<Record<(typeof groups)[number], Hit[]>> };
const destination = (q: string) =>
  "/discover/search?q=" + encodeURIComponent(q);

function Suggestions({ query }: { query: string }) {
  const [matches, setMatches] = useState<Matches>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      api<Matches>(
        "search?limit=2&type=" + groups.join(",") + "&q=" + encodeURIComponent(query),
      )
        .then((data) => {
          if (live) setMatches(data);
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <>
      <div role="status">
        {failed
          ? "Suggestions unavailable"
          : !matches
            ? "Searching…"
            : !Object.values(matches.results).some((rows) => rows.length)
              ? "No matches yet"
              : null}
      </div>
      {groups.map((group) => {
        const rows = matches?.results[group];
        if (!rows?.length) return null;
        return (
          <section key={group}>
            <strong>{labels[group]}</strong>
            {rows.map((row) => (
              <Link
                key={row.id}
                href={row.href ?? destination(query) + "&type=" + group}
              >
                {row.title ?? row.name}
              </Link>
            ))}
          </section>
        );
      })}
      <button type="submit">Search for “{query}”</button>
    </>
  );
}

export function SearchBox({
  inputRef,
  viewerId,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  viewerId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [value, setValue] = useState("");
  const query = value.trim();
  const storageKey = "mdp:search:" + (viewerId ?? "guest");

  function show() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved))
        setRecent(saved.filter((q) => typeof q === "string").slice(0, 5));
    } catch {
      /* Search works without browser storage. */
    }
    setOpen(true);
  }

  function save(items: string[]) {
    setRecent(items);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      /* Private browsing. */
    }
  }

  return (
    <form
      className="mdp-search"
      action="/discover/search"
      role="search"
      aria-label="Whole site"
      onSubmit={() => {
        if (query.length >= 2)
          save([query, ...recent.filter((q) => q !== query)].slice(0, 5));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          inputRef.current?.focus();
          setOpen(false);
        }
      }}
    >
      <Search size={16} aria-hidden="true" />
      <input
        ref={inputRef}
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={POPUP_ID}
        aria-autocomplete="list"
        aria-label="Search Meet-Date-Party"
        name="q"
        placeholder="Search"
        autoComplete="off"
        maxLength={80}
        value={value}
        onFocus={show}
        onClick={show}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div
          id={POPUP_ID}
          role="dialog"
          aria-label="Search suggestions"
          className="mdp-suggestions"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
        >
          {query.length >= 2 ? (
            <Suggestions key={query} query={query} />
          ) : query || !recent.length ? (
            <span>Enter at least two characters to search.</span>
          ) : (
            <>
              <strong>Recent searches</strong>
              {recent.map((q) => (
                <Link key={q} href={destination(q)}>
                  {q}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  save([]);
                  inputRef.current?.focus();
                }}
              >
                Clear history
              </button>
            </>
          )}
        </div>
      )}
    </form>
  );
}
