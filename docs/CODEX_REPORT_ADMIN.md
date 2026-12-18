# Meet Date Party staff admin

## Scope and implementation

The changes are local. No commit, push, deployment, server startup, database work, dependency installation or payment operation was performed. No schema change is needed. The staff gate, server permissions, role rules, audit handlers and billing endpoints are unchanged. The page passes the signed-in staff member's display name and avatar reference to the console after the existing staff check.

- The 56px bar, section rail, page links, mobile tabs and More dialog replace the former two-level navigation. Theme and site controls are under the avatar. The bell shows open social and legacy reports. Dating availability is separate. Sections use counts when supplied by the existing overview APIs.
- Search submits to People, Posts, Events and Venues using their existing controls and permissions. Results can be narrowed to one of these four groups. Other modules use their own searches.
- Overview keeps the existing metrics and charts and adds recent accounts, open reports, import results and shortcuts. Preview errors have independent retries.
- Shared tables have labelled mobile cards, column sorting, local search where appropriate, page controls and details. Full user, ticket, incident, source and job views use the original data. Other detail panels summarize displayed fields only. Masked fields stay masked. The people bulk actions keep their permission checks and step-up flow.
- The existing native dialog handles Escape, focus containment and focus return. Details align right on desktop and use the shared bottom sheet on phones. Actions that accept reasons require one. Source, duplicate, ticket, configuration, category and Slack actions now ask for confirmation. No payment or refund request logic changed.
- Existing design tokens provide the light and dark palettes. Replaced the old sidebar, constrained content width, wide phone table rules and extra source navigation. The staff code sign-in uses an MDP mark and full product name.

## Page status

Paths below are relative to `/admin` except where noted. Done means implemented and checked locally in code. No page has been visually signed off. Partly identifies remaining UI limitations beyond the shared verification gaps below.

| Page | Status | Coverage and limits |
| --- | --- | --- |
| /login on the staff host | done | MDP staff branding and existing email code form |
| /admin | done | Overview, quick actions, alerts, health and previews |
| queue | partly | Read-only preview and detail panel. Review still opens the appropriate moderation service. The API defaults to 100 recent rows. |
| moderation, reports | done | Report and target filters, search, details and reason dialog |
| blocks | done | Username search, details and removal confirmation |
| creators | done | Status filter, search, approval and rejection |
| age | done | Verification filters, details and review dialog |
| dating, matches | partly | Staff handoff remains. Separate /dating/admin service not touched. |
| users | done | Search, filters, API sorting, selection, export and account drawer |
| staff | done | Tier filter, local search, account drawer and role checks |
| posts, content | done | Search, filters, details, removal and restore |
| comments | done | Search, detail panel and deletion dialog |
| communities | done | Search, existing moderation actions and confirmations |
| outings | done | Search, filters, details and cancellation |
| events | done | Search, status filters, actions, details and delete safeguards |
| venues | done | Search, claims, status filters and reason dialog |
| organizers | done | Search, verification filters and review actions |
| nightlife | done | Separate searchable venue and event lists |
| categories | done | Filters, search, order, label and enabled controls with confirmation |
| sources | partly | Search, enabled filter, settings and records drawers. Initial empty registry uses the seed and create forms without the table header. |
| imports | done | Source and status filters, page search, job drawer and failures |
| duplicates | done | Filterable list, side-by-side comparison drawer and confirmations |
| geo | partly | City and coverage tables. Initial no-city state keeps the setup message in place of the city table. |
| jobs | done | Run list and detail, refresh action and usage error handling |
| analytics | partly | Responsive charts and funnel table. Empty funnel uses its own message without table controls. |
| usage | done | Searchable limits, meters and detail panel |
| seo | partly | Existing report and external tools, no table search or sorting |
| support | done | Ticket filters, contact reveal, notes and confirmed updates |
| incidents | done | Status filtering, page search, detail and update flow |
| flags | done | Search, state filter, creation and management |
| announcements | done | Banner editor and searchable history |
| integrations | done | Connection table and Slack linking with confirmed unlink |
| config | partly | Responsive setting editors and confirmations. No list search or pagination. |
| audit | done | Actor and action search, details and paging |
| security | done | Security event search, details and paging |
| plans | done | Price and tier tables. Unknown unit prices display a dash. |
| subscriptions | done | Member search and subscription details |
| purchases, payments, transactions | done | Payment filters, search and details |
| refunds | partly | Charge table and details. Existing partial amount issue remains below. |
| revenue | done | Existing totals, bars and monthly table |
| payouts | done | Status filters, details and confirmed actions |

## Verification

The following are the exact check commands, with output filters omitted. Ran type, lint and full test checks after shell work, overview, shared lists, source and operations work, and final changes.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed. An intermediate source drawer JSX syntax error was corrected. |
| `npm run lint` | Passed with 25 warnings outside the changed files. Replaced an initial queue anchor flagged by lint with Next Link. |
| `npx eslint src/components/admin --quiet` | Identified the queue anchor on the first pass. Subsequent full lint passed. |
| `npx vitest run` | Startup failed with EPERM writing the bundled config to the linked node_modules/.vite-temp directory. |
| `npx vitest run --configLoader runner --no-cache` | Full suite ran without exclusions. Initially 566 passed. Final run had 615 passed, 15 failed and 6 skipped across 51 files. 48 files passed and 3 failed. |
| `npx vitest run --configLoader runner --no-cache tests/admin-layout.test.ts` | Final run passed all 49 new tests. The initial sign-in render needed a test router stub. Covers all registered routes, aliases, single main landmark, table labels, local versus server paging and staff branding. |
| `git diff --check` | Passed |
| `git status --short` and `git diff --stat` | Reviewed changes. The pre-existing untracked node_modules link remains untouched. |

Formatting and local checks also used these commands.

```sh
npx prettier --write --print-width 150 src/components/admin/{console,kit,queue,staff-login}.tsx src/app/admin-console.css tests/admin-layout.test.ts
npx prettier --write --print-width 150 src/components/admin/kit.tsx tests/admin-layout.test.ts
node -e 'for(const name of ["admin-console","discovery-admin","discovery-data"]){const file="src/app/"+name+".css"; require("postcss").parse(require("fs").readFileSync(file,"utf8"),{from:file}); console.log(name,"OK")}'
node -e 'const p=require("playwright"); console.log(require("fs").existsSync(p.chromium.executablePath()))'
```

Formatting succeeded and all three stylesheets parsed. The Chromium availability check returned false.

### Database failures

Prisma reported missing `DATABASE_URL` in all three files. No tests were removed, weakened or newly marked skipped. No existing markup or copy assertions were changed.

- `tests/account-deletion.test.ts` had 9 failures covering scheduling, admin refusal, cancellation, email verification, suspension, dating purge retry, export, purge and admin deletion.
- `tests/login-code.test.ts` had 6 failures covering issuance, single use, lockout, expiry, user verification and suspended accounts.
- `tests/social-db.test.ts` failed during database setup and cleanup. The runner reported six skipped tests.

## Bugs and follow-ups

- The previous phone CSS forced 760px tables. The configuration checkbox label also inherited a 36px selection-cell width. Both were corrected. A failed SerpApi request previously stayed in loading. It now shows a retry. The source module had a nested main landmark, now removed.
- The existing refund confirmation can open while the partial amount field sits behind the modal. This needs a separate billing review. The refund flow was left intact.
- Column sorts apply to the loaded result or current server page. People retains its API sort. Search on a server page is labelled when local. Local pagination cannot reach records beyond API caps. Full result sorting and paging for capped endpoints would need API work. Some screens retain separate filter and search rows, and empty screens are not fully uniform.
- No browser, live authentication, data-backed interaction, audit-write or payment checks were performed. Verify light and dark themes at 1440, 1280, 768, 390 and 360px, including page overflow, sticky controls, bottom clearance, long content, keyboard focus and restoration, screen reader labels, touch targets and AA contrast. Static rendering and CSS parsing cannot establish these results.

## Browser verification (follow-up, 2026-12-19)

The sections above describe the work before any browser check. Every admin page was then opened against the local databases as a staff administrator at 1440 and 390 px in light and dark themes, with extra overflow scans at 1280 px.

Fixed after looking at the pages:

- The refund amount is now its own step. The confirmation dialog opens after Continue, so it no longer covers the amount field. The request is unchanged.
- Import runs table cut off its Details button. Status badges wrapped inside the word. Filter bars inside a card looked like a second card.
- Phones: search boxes shrank to a few letters, sort controls wrapped over several lines, and the open section tab could be off screen.
- Empty lists have an icon and more height. Form labels sit above their fields. Status names start with a capital letter.

With `DATABASE_URL` set to the local database, all 636 tests pass, including the 15 listed as failing above.
