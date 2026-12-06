# Dating reliability fixes (2026-12-06)

Not committed or deployed. Matching/ranking algorithm unchanged (`rankByIntent`, eligibility rules).

| ID | Change | Files |
|---|---|---|
| CODE-005 | `api()` catches network errors, checks status before parsing, only parses JSON bodies, and throws a typed `DatingApiError` (`status`, `retryable`) with friendly text. A 5xx or HTML body gives "Dating is temporarily unavailable…". WebSocket `JSON.parse` is now guarded. | `src/components/dating/api.ts`, `dating-app.tsx` |
| CODE-004 | `useLoad(url \| null)` now returns `loading`. New `LoadError` (message plus "Try again"). Skeletons and retry added to Discover, Person, Likes, Connections/Messages, Chat, Notifications, Plans, Checkout and Admin. Reuses `ProfileCardSkeleton` and `ListSkeleton`. | `dating-app.tsx` |
| CODE-007 | New `GET /conversations/:id/match` returns the same shape as a `/matches` item (with `peer_id` and `profile`). Chat uses it instead of searching the first 50 matches. The Safety link falls back to `/safety` and never produces `?user=undefined`. | `modules/dating/src/server/app.ts`, `dating-app.tsx` |
| CODE-006 | Admin fetches only when `me.role === "admin"` (`useLoad(null)` skips the request). Search is debounced by 300 ms. | `dating-app.tsx` |
| CODE-008 | `eligible()` now delegates to `eligibleCandidates()`. Likes/passes are excluded in SQL with `NOT EXISTS` (opt-in flag). Consent and latitude are pre-filtered in SQL. Intentions come from the same row, so there is no second query and no O(n·m) `includes`. Viewer and preference queries run in parallel. The early return happens before the candidate query when the viewer has no consent or location. | `modules/dating/src/server/app.ts` |
| LIVE-017 / CODE-014 | New `src/lib/login-redirect.ts` (`safeNextPath`, `loginRedirect`) is same-origin only and rejects `//`, `/\`, control chars, `/login` and paths over 2 KB. Used for the protected-route redirect in `[[...slug]]/page.tsx` and the `/dating/*` page. Dating's internal `/login` route now passes `next=/dating`. The login flow already honours `next` (`oauthNext`, `CodeSignIn`, server-side signed-in redirect). | `src/lib/login-redirect.ts`, `src/app/[[...slug]]/page.tsx` (one line plus import), `src/app/dating/[[...slug]]/page.tsx`, `tests/login-redirect.test.ts` |
| CODE-019 | The 7 s poll for `/messages`, `/creator/messages` and `/notifications` stops when `document.hidden`. On `visibilitychange` it polls once immediately and then resumes. | `src/components/experience.tsx` |

## CODE-008 scope note
The age (`age()` in JS), haversine distance and unified-identity (`sharedEligibleIds`, a second database) filters stay in JS so that results remain identical. Because of that, LIMIT/OFFSET cannot be pushed into SQL without re-implementing those filters in SQL, which could change edge results such as float distance or birthday boundaries. The main costs are removed: the seen-list load, the O(n·m) filtering and the extra intentions query.

`modules/dating/tests/discovery-equivalence.test.ts` seeds 60 varied profiles (ages, genders, consent, location, intentions, only-matching, wanted intentions, suspended or unverified accounts, and 400 random likes, passes and blocks). For every viewer it checks pages (0/50, 0/5, 5/5, 10/20) against a verbatim copy of the old implementation. It passes and is wired into `npm run test:dating`.

## Verification
- `npm run typecheck:dating`: pass.
- `npm run typecheck`: one error in `src/components/ui/confirm-dialog.tsx:72` (duplicate `title`). This is not in my files and comes from a parallel agent.
- `npm run lint`: 0 errors. The warnings are pre-existing and not in edited files.
- `npm test`: 41 files and 519 tests pass, plus the new login-redirect test.
- `npm run test:dating` (local docker compose DB on 127.0.0.1:55439): 37/37 pass, including the equivalence test.

## Follow-up (owner decision, 2026-12-06)
- Discovery candidates now use a stable tie-break: `ORDER BY last_active DESC NULLS LAST, id`. There is no last-active column, so "last active" means the later of `profiles.updated_at` and the user's newest `user_sessions.created_at`. `rankByIntent` is stable, so it still decides the order and ties follow this order. There is still no full SQL paging.
- Fixed `profiles()` so it returns rows in the order of the input ids. Before, it returned rows in database order, which discarded the ranked order within each page. This affected every caller, but the other callers already re-map by id.
- The equivalence test now checks the same set as legacy, the same intent-rank sequence, the tie-break order, and that pages 0/5 + 5/5 + 10/40 put together equal the full list. The seed spreads last-active values.
- The dating admin heading is now "Dating operations".
- typecheck:dating passes, test:dating passes 37/37, lint has 0 errors.
