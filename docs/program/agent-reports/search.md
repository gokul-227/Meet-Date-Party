# search agent report (phase 15 + integration gaps + 18+ rule + city aliases) — 2026-12-04

## Implemented
- **Global search** `GET search?q=&type=all|events|venues|communities|people|organizers|artists|cities&city=&limit=&adult=1`
  (pg_trgm `%`/`similarity` + ILIKE, prefix matches first). Only PUBLIC+PUBLISHED upcoming events, ACTIVE venues,
  PUBLIC non-removed communities. People: signed-in only; only users who opted in (showInGoTogether or
  openToNetworking) or have a public creator profile; blocks in both directions; never self; city-level only.
  Events by blocked creators and communities owned by blocked users are excluded. 18+ events/venues only with
  `adult=1` AND signed in.
- **Discover hub** `GET discover?city=&adult=1`: trending by RSVP velocity (GOING x2, 48h half-life, last 7 days,
  next 30 days), "coming up soon" fill, event category tiles with counts (adult tile hidden unless opted in), venue
  category chips, community count.
- **Recommendations** `GET recommendations?city=&limit=` (signed in): category weights from saved events (2),
  GOING (3), INTERESTED (1); excludes already saved/RSVPed, 18+ unless opted in, blocked creators.
- **UI** `discover.tsx` + `src/app/discovery-discover.css` (imported by the component): /discover hub (hero search,
  category tiles, trending, upcoming, recommendations, places/communities), /discover/search?q=&type= (tablist,
  per-type sections, "See all"), /cities (featured), /cities/:slug (city hub, "Make this my city", alias redirect via
  router.replace). Skeleton/empty/error states; session-only 18+ toggle for signed-in users.
- **City aliases** (`city-aliases.ts`, `geo.ts resolveCitySlug`): exact → ASCII/diacritic strip (zürich-ch) → alias
  table checked against real City rows (cologne-de→koeln-de, zurich-ch→zuerich-ch, wien-at→vienna-at,
  praha-cz→prague-cz, lisboa-pt→lisbon-pt, roma/milano/firenze/napoli/torino, kobenhavn, warszawa, geneve, kiev,
  bruxelles, den-haag, goteborg, moskva, …) → country-scoped ae/oe/ue fold (dusseldorf-de→duesseldorf-de).
  `GET cities/:slug` serves the canonical city with `redirectTo`; `GET cities/resolve?slug=` returns `{slug}`.
  Note: English exonyms (munich-de, vienna-at, prague-cz, rome-it, milan-it, copenhagen-dk, warsaw-pl, lisbon-pt)
  are already the canonical slugs in the DB. No aggregation code changed.
- **18+ creator posts** (`adult-content.ts`): allowed, never monetizable. Legacy `POST posts` accepts `explicit`,
  rejects 18+ with SUBSCRIBERS visibility / PPV / tier (also on edit of an already-monetized post);
  `ppv/:id/price`, `ppv/:id/purchase`, `tiers/assign` reject 18+ posts. Feed, `ppv/:id`, comments return no
  body/media unless signed in + `?adult=1` (author/admin always). Media of 18+ posts require a signed-in viewer.
  Composer has a "Mark as 18+" checkbox; feed shows an 18+ badge and an age gate ("I am 18 or older").
- **Integration gaps**: `<CreatorExtras username>` mounted under creator profiles and `<HomeExtras>` on /home
  (experience.tsx); feed serializer returns `preview`, `ppvPriceCents`, `tier {id,name,priceCents}` for locked
  posts (and shows unlock options); `postId` passed to canRead in media (storage.ts readMedia) and legacy
  comments/likes/bookmark; `communityId: null` in legacy `feed()` (privacy leak fixed); event page "Find people to
  go with" links to /go-together/event/:id (events.ts goTogetherHref + ev-detail.tsx).

## Files
Created: src/lib/discovery/{adult-content,city-aliases}.ts, src/app/discovery-discover.css,
tests/{search-logic,search-db}.test.ts. Replaced stubs: src/lib/discovery/handlers/search.ts,
src/components/discovery/discover.tsx. Modified: src/lib/discovery/handlers/{geo,creator,events}.ts,
src/components/discovery/ev-detail.tsx, src/components/{experience,workspace-forms}.tsx, src/lib/{queries,storage,types}.ts,
src/app/api/[...path]/route.ts, tests/events-db.test.ts (goTogetherHref expectation), docs/program/schema-requests.md.

## Tests
`npx vitest run` → 17 files, 204 tests passed (search-logic 12, search-db 9 against the local DB with prefixed rows).
`npx tsc --noEmit` → clean. `npx eslint` on touched files → 0 errors (pre-existing unused-var warnings only).

## Known gaps
- The shell's global search form posts to legacy `/search`; point it at `/discover/search` (social-shell.tsx, not mine).
- Page-level 308 for city aliases would need page.tsx (architect) to call `resolveCitySlug`; today the client replaces the URL.
- `Post.explicit` column requested; marker is a `[18+]` preview prefix meanwhile. Tips are per creator (no post tips).
- social.ts (reactions) still calls canRead without postId (social agent's file).
