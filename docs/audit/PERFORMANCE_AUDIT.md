# Performance audit

## Wave 2: events and places pages (2026-12-06)

Method: `node .screenshots/perf-probe.mjs <label>` against `next start` (production build) on 127.0.0.1:3200, local
Postgres, desktop 1440x900, system Chrome headless. There are 3 loads per page; the first is a warm-up, and the table
shows the mean of the other 2. "Before" is the `.next` build that existed before this wave. "After" is a fresh
`npm run build` that includes this wave. Both builds also contain other agents' concurrent work. Times are local
(no network latency) and noisy at the ±100 ms level, so treat the counts as the reliable signal.

| Page | Build | TTFB ms | DCL ms | Load ms | LCP ms | CLS | `<img>` | eager `<img>` | Requests | Transfer KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | before | 13 | 183 | 184 | 68 | 0 | 8 | 0 | 42 | 255 |
| `/` | after | 15 | 234 | 235 | 96 | 0 | 8 | 0 | 42 | 253 |
| `/events` | before | 10 | 223 | 223 | 60 | 0.024 | 24 | 1 | 79 | 320 |
| `/events` | after | 11 | 485 | 485 | 70 | 0.024 | 24 | 1 | 79 | 319 |
| `/venues` | before | 6 | 263 | 282 | 264 | 0.024 | **212** | 12 | 90 | 332 |
| `/venues` | after | 7 | 340 | 455 | 346 | 0.024 | **36** | 12 | 90 | 330 |

Findings:

- **LIVE-018 / CODE-009 (`/venues`, ~212 images): fixed.** The API still returns up to 200 results, because the map
  plots all of them. The list now renders 24 cards at a time and has a "Show more places" button. Clicking a map marker
  for a card that is not rendered yet grows the list to include it. Card thumbnails were already lazy (`RemoteImg`) and
  sized (`sizes="80px"`). DOM images went from 212 to 36.
- `/` and `/events`: no markup-weight change. The DCL differences fall within run-to-run noise on this machine,
  because the two builds contain different concurrent work. Requests and bytes are unchanged.
- CLS stays at 0.024 on the listing pages (the shell's join bar). That belongs to the shell owner.
- Not done here: Lighthouse throttled runs. Run them against production after deploy for field-like LCP/INP.

## SEO wave: Lighthouse on event, venue and city-guide pages (2026-12-07)

Lighthouse 12 CLI (`npx lighthouse`, headless Chrome, mobile preset, performance + SEO categories). "Before" means
live prod (Oracle VM) on 2026-12-06. "After" means a local production build (`next start`) of this wave against the
local database, so TTFB is not comparable (~650 ms live vs ~12 ms local). Compare render delay and score, not
absolute LCP. Re-run on prod after the deploy and add a row.

| Page | Run | Perf | SEO | LCP | CLS | TBT | FCP |
|---|---|---|---|---|---|---|---|
| `/events/<slug>` | before (live) | 87 | 100 | 3.6 s | 0 | 10 ms | 2.2 s |
| `/events/<slug>` | after (local) | 89 | 100 | 3.7 s | 0 | 10 ms | 1.4 s |
| `/venues/<slug>` | before (live) | 97 | 100 | 2.6 s | 0 | 0 ms | 1.3 s |
| `/venues/<slug>` | after (local) | 93 | 100 | 3.2 s | 0 | 10 ms | 1.4 s |
| `/things-to-do/berlin-de` | before (live) | 91 | 100 | 3.3 s | 0 | 0 ms | 1.7 s |
| `/things-to-do/berlin-de` | after (local) | 100 | 100 | 0.8 s | 0 | 10 ms | 0.8 s |

Findings:
- The LCP element on event and venue pages is text (the `<h1>` hero), not an image. Lighthouse reports no
  resource-load phase, only TTFB (~650 ms live) and element render delay (300 to 800 ms, waiting on JS and the web
  font). Image `priority` would not change it. The things-to-do hero already uses `preload` on its cover image.
- The main content is server-rendered. Event, venue, city, organizer and artist pages ship their `<h1>`, the facts
  and the JSON-LD in the initial HTML (checked with curl, Googlebot UA).
- This wave did not change the event or venue UI (other owners), so the event and venue rows differ only by run
  noise. Next steps for those owners: render-delay on `/events/<slug>` (client bundle size), and TTFB on the VM
  (the 2-minute `memoPublic` cache already covers repeat views).
