# Live site inspection — meet-date-party.com

Date: 2026-12-06. Method: chrome-devtools MCP, one tab in the existing Chrome window (closed afterwards), anonymous (logged out on the public site). Read-only: no logins, no form submissions.
Widths: 1440x900 (desktop), 768x1024 (tablet, touch), 390x844 and 320x640 (mobile, touch, DPR 2).
Per page and width, checks run in the page: horizontal overflow (`scrollWidth > innerWidth`), elements past the right edge, broken images (`complete && naturalWidth===0`), images with no alt, interactive elements under 44px, controls with no label, resources that returned 4xx/5xx (Resource Timing `responseStatus`), and the h1 text. Console errors, warnings and issues were collected at 1440. Screenshots (viewport only): `.screenshots/audit-baseline/<route>-<width>.png` (88 files).
Route sources: `src/app/**/page.tsx` (most public routes are served by the catch-all `[[...slug]]`) and `sitemap.xml`, plus its sub-sitemaps for pages, cities, events, venues, communities and guides.

## Summary across all routes
- Broken images: **0** on every page at every width.
- Images missing an `alt` attribute: **0**.
- Failed (4xx/5xx) resource requests: **0**. The only console 404 was the document for the 404 test route, which is expected.
- Console errors: **none**. Chrome "issue" `A form field element should have an id or name attribute` appeared on /events (1), /venues (4) and /creators (1).
- Page-level horizontal overflow: **/things-to-do/barcelona-es and /things-to-do/barcelona-es/concerts at 320**. The layout viewport grew to 332px.
- Content clipped at the right edge (the page does not scroll, but content is cut off): /events and /nightlife at 320.
- Header overlap (all app-shell pages at 390 and 320): the Search button (x 164–204) and the compose "+" button (x 195–235) overlap by about 9px.
- The compose "+" button (`.mdp-compose-shortcut`) has no accessible name on every app-shell page.
- Tap targets under 44px are common. Header round buttons are 40x40, and inline text links are about 18px tall. Lighthouse (mobile, home) gave Accessibility 96, Best Practices 100 and SEO 100. Its only failure was `target-size` on the landing footer links (Discover, Terms; 16px tall).
- Two visual shells: the legal and things-to-do pages use a minimal header with no bottom tab bar. The app pages use a sidebar on desktop and a bottom tab bar on mobile.

## Per-route findings
Columns: overflow / broken img / tiny(<44px) count / unlabeled controls / console (1440) / notes. Tiny counts are listed as 1440·768·390·320.

| Route | Overflow | Broken img | Tiny targets | Unlabeled | Console | Notes |
|---|---|---|---|---|---|---|
| `/` (landing + login card) | none | 0 | 32·32·32·32 | 0 | clean | Title OK. The "All 1119 events" count differs from Discover's "3187" and /events' "7,737" (LIVE-009). Footer links fail Lighthouse target-size. |
| `/discover` | none | 0 | 34·22·21·20 | compose "+" | clean | Category "Other" is the largest bucket (1392). Header search placeholder is truncated ("Search Meet-Date"). Header Search/+ overlap at ≤390. |
| `/events` | clipped at 320 (`.ev-cityhead` 335, `.ev-bar` 343, `.ev-tabs` 335) | 0 | 80·68·57·50 | compose "+", `.ev-row-thumb` links (no text) | 1 form-field issue | At 320 the city card, the "Near centre" tab and the search field are cut off at the right edge (screenshot events-320). The h1 is just "Berlin". |
| `/events/[slug]` (saison-lu-…-g61ijv, Nantes) | none (breadcrumb links scroll inside their container at ≤390) | 0 | 43·29·27·26 | compose "+" | clean | "Who's going" shows 3 avatar bubbles next to "0 people going". The "Enjoying the tour?" sign-up popover covers the right column at 1440. On mobile, the sticky ticket bar, the sign-up bar and the tab bar together take up about 25% of the viewport. The header city chip says "Berlin" on a Nantes event. The source/licence chip text is very long. |
| `/nightlife` | clipped at 320 (`.nl-head` 337, `.nl-bar` 345, `.ev-tabs` 337) | 0 | 73·61·60·59 | compose "+", thumb link | clean | Chip row overflow is inside a horizontal scroller (by design). h1 "Berlin". |
| `/venues` | none | 0 | 240·228·226·223 | compose "+" | 4 form-field issues | 212 images on one page (heavy). |
| `/venues/[slug]` (bellboy-berlin-oirmcc) | none | 0 | 30·18·17·16 | compose "+" | clean | The hero uses a stock image labelled "Illustration". "Hours unknown"; Upcoming (0). |
| `/communities` | none (chips scroll inside container) | 0 | 57·49·48·47 | compose "+" | clean | — |
| `/communities/[slug]` (mdp-berlin-nightlife) | none | 0 | 38·30·29·28 | compose "+" | clean | **Two h1 elements** ("Berlin Nightlife", "Berlin NightlifeOfficial"). The second one is missing a space before the badge text. |
| `/cities` | none | 0 | 20·8·7·6 | compose "+" | clean | — |
| `/cities/[slug]` (london-gb) | none (links in horizontal scrollers) | 0 | 77·65·64·62 | compose "+" | clean | — |
| `/creators` | none (pill row scrolls) | 0 | 32·20·19·18 | compose "+" | 1 form-field issue | **No page-specific `<title>`** (uses the site default). |
| `/about` | none | 0 | 15·20·20·19 | 0 | clean | Legal shell. At 320 the logo wraps onto 2 lines. |
| `/contact` | none | 0 | 11·16·16·15 | honeypot input (aria-hidden, OK) | clean | Form not submitted (read-only). |
| `/terms` | none | 0 | 12·17·17·16 | 0 | clean | — |
| `/privacy` | none | 0 | 11·16·16·15 | 0 | clean | — |
| `/impressum` | none | 0 | 8·13·13·12 | 0 | clean | — |
| `/things-to-do` | none | 0 | 269·269·269·268 | 0 | clean | About 269 small inline text links (a link directory). |
| `/things-to-do/[city]` (barcelona-es) | **page overflow at 320: 332px** (`.ttd-shell`/`.ttd-main` 320/332; `.ttd-links` 296/300) | 0 | 92·92·92·90 | 0 | clean | — |
| `/things-to-do/[city]/[topic]` (barcelona-es/concerts) | **page overflow at 320: 332px** | 0 | 141·141·141·139 | 0 | clean | 74 images. |
| `/login` | none | 0 | 23·11·10·9 | compose "+" | clean | **Generic `<title>`.** The h1 is the brand name. |
| 404 (`/this-does-not-exist-xyz`) | none | 0 | 1 | 0 | expected doc 404 | Clear "ERROR 404 / This page isn't available" with links home and to events. Generic title. |

## Routes not verifiable (need test credentials)
These were recorded as **unverified — needs test credentials**. Each one redirects anonymous users to `/login`:
`/dating` (no `next=` param), `/go-together`, `/groups`, `/saved`, `/messages`, `/notifications`, `/settings`, and `/events/new` (Submit event).
These returned 200 to an anonymous curl but were not inspected in the browser: `/events/calendar` and `/events/tickets`.
These return 404: `/calendar`, `/tickets`, `/profile`, `/me`, `/signup`, `/sign-in`. No in-app links to them were found during this pass.

## admin.meet-date-party.com
- Anonymous HTTP request (curl): `/` and `/admin` return 307 → `/login?next=%2Fadmin`. `/login` returns 200 with h1 "Meet-Date-Party Staff". The response sets a strict CSP (`frame-ancestors 'none'`), and the page carries `noindex, nofollow`.
- In the shared Chrome profile, the admin root rendered an "Operations overview" dashboard. That means a pre-existing staff session cookie is present in that browser; no login was performed. To stay within read-only, no-auth scope, the dashboard was **not** inspected, and the one screenshot taken was deleted. All admin routes: **unverified — needs test credentials / explicit approval**.
- The admin document `<title>` is the public-site default ("Meet-Date-Party: events, nightlife and people to go out with").

## Lighthouse
Run once: home (`/`), mobile, snapshot mode. Accessibility 96, Best Practices 100, SEO 100, Agentic 100. One failure: `target-size` (footer nav links). Performance was not measured (the tool excludes it). No Lighthouse runs were done on the event or listing pages.
