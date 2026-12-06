# Wave 3: social pages

Owner scope: `/home`, `/feed` (feed, composer prompt, post card, comments, reactions, stories), `/[username]`
(+ `/posts`, `/media`), `/creators`, `/explore`, `/search`, `/bookmarks`, `/saved`, `/videos`. Direction: evolve the
current Facebook-style look and red/pink brand, light and dark. No business logic, API, data or route changes.
Nothing is committed.

## Changes

| Area | Fix | Files |
| --- | --- | --- |
| Native dialogs | The hand-rolled `<dialog>` + `ask()` prompt is gone. Delete post and Subscribe use `useConfirm()` (danger style for delete, sandbox wording for subscribe). Report uses a new `ReportPostDialog` (Modal + Textarea, 10-char check inline). Edit post opens in a `Modal` instead of an inline panel with a bare "Close editor" button. | `experience.tsx`, `pages/report-post-dialog.tsx`, `pages/profile-page.tsx` |
| Reactions / save | Like is optimistic (no full page reload, no "Saved successfully." banner); it rolls back and toasts on error. Save/unsave updates in place, and on `/bookmarks` unsaving removes the card. Delete removes the card in place. Share confirms with a toast. Signed-out Like goes to `/login`. | `experience.tsx` |
| Comments | Comment author links to the profile, each comment shows a relative time, the input autofocuses, the send button shows a spinner, the comment count bumps locally, errors toast. Long words wrap (`overflow-wrap:anywhere`). | `experience.tsx`, `social.css` |
| Timestamps | Post time is a `<time datetime>` with the full date as a tooltip. | `experience.tsx` |
| Home hierarchy | The composer prompt now sits directly under stories (it was below four discovery blocks). For-you/discovery blocks follow, then a "Latest posts" heading above the feed. | `experience.tsx`, `social.css` |
| Load error | A feed that fails to load shows `ErrorState` with Try again instead of the inline red bar. | `experience.tsx` |
| 18+ gate | Age-gated posts no longer show their preview text either (only author, time, "18+" badge and the gate). The gate explains what is hidden. The server rules (`adult-content.ts`) are unchanged. The 18+ badge failed contrast in dark; it now uses `--text-1` on `--danger-soft`. | `experience.tsx`, `social.css` |
| CODE-009 | `/creators` list is fetched only on `/creators`, `/explore`, `/search` (was every social route, serialised before the page's own data). | `experience.tsx` |
| CODE-009 `/search` | New `SearchPage`: one box (URL-synced `?q=`, debounced) that shows Creators (client-side match), People, Events, Places and Communities from the existing `search` API, with "See all" into `/discover/search` and a link to full search for organizers/artists/cities. Idle, loading, error, no-results and results states. | `pages/search-page.tsx`, `social.css` |
| `/explore` | Same creator grid, titled Explore, plus shortcuts to Events, Places, Communities and Search. Categories now include every category creators actually use. Empty state offers Clear filters. Search input has `name` (LIVE-015). | `pages/creators-page.tsx` |
| `/saved` | Rebuilt with primitives: header card with count, filter chips with counts, Saved posts link, list rows with icons, ghost Remove button with an accessible name, removal in place with a toast (no refetch), skeleton, ErrorState and EmptyState. Fixed a 390px overflow. | `discovery/social.tsx`, `social.css` |

## Verification

- Local seed (local DB only, refuses non-local URLs): `.screenshots/wave3-social/seed.mjs` creates `w3_maya` (creator,
  long name, public, subscribers-only and 18+ subscribers-only posts) and `w3_fan` (follows her, one comment, one like).
- Sweep: `.screenshots/wave3-social/sweep.mjs` (signed-out, fan and creator) over 14 page/role combinations at
  1440/768/390/320 in light and dark; screenshots in `.screenshots/wave3-social/` (baseline in `before/`), summary in
  `sweep-final.txt`. It checks page overflow, axe wcag2a/aa serious+critical (1440 and 390), native dialogs, and that
  the 18+ post text never appears for the signed-out user or the fan who has not opted in.
- Baseline found: 18+ preview text visible behind the gate, dark-mode 18+ badge contrast (axe serious), and `/saved`
  overflow at 390. All fixed. Horizontal chip rows scroll on their own and are not page overflow.
- Final sweep (`sweep-final.txt` plus a 320 re-check after the composer fix): no page overflow, no axe serious or
  critical issues, no native dialogs, and no 18+ leak for any role, width or theme.
- `npm run typecheck` passes. `npm run lint` has 0 errors (27 warnings, none new). `npm test` passes (48 files,
  566 tests). `npm run build` passes.
- Also fixed: the composer action labels overflowed at 320px; they now shrink and truncate (`social.css`).
- Dev-server note: the shared dev server (port 3100) intermittently showed another agent's in-progress build error
  (`account/settings.css` missing) during sweeps; those runs report `document-title`/`html-has-lang` on the error
  overlay, not on these pages.

## Page completion tracker (spec section 18)

Steps: 1 discovered · 2 functionality understood · 3 issues documented · 4 redesign planned · 5 UI implemented · 6 desktop verified · 7 mobile verified · 8 interactions verified · 9 regression tests · 10 docs updated

| Page | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/home` | x | x | x | x | x | x | x | x | - | x | Composer moved up; optimistic reactions |
| `/feed` | x | x | x | x | x | x | x | x | - | x | Shares post card changes |
| Post card / comments | x | x | x | x | x | x | x | x | - | x | Dialogs replaced, 18+ preview hidden |
| `/[username]` (+ media) | x | x | x | - | x | x | x | x | - | x | Subscribe confirm; layout kept |
| `/creators` | x | x | x | x | x | x | x | x | - | x | Dynamic categories, empty/clear |
| `/explore` | x | x | x | x | x | x | x | x | - | x | Shortcuts added |
| `/search` | x | x | x | x | x | x | x | x | - | x | CODE-009, new SearchPage |
| `/bookmarks` | x | x | x | - | x | x | x | x | - | x | Unsave removes in place |
| `/saved` | x | x | x | x | x | x | x | x | - | x | Rebuilt with primitives |
| `/videos` | x | x | - | - | - | x | x | - | - | x | Checked only; no change |

## QUESTIONS FOR OWNER

1. Tips to 18+ creators: the server rejects them (SEC-004), but the profile still shows the tip form, and the user only
   learns on submit. Hiding it needs a `tipsAllowed` flag on the `tiers` response (an API change). OK to add?
2. Should the 18+ gate keep hiding a post's preview text (current behaviour after this wave), or show the creator's
   teaser line?
3. `/search` now searches inside the social shell. Should `/discover/search` redirect to it (or the reverse) so there is
   one search page?
4. Feed pagination stays a "Load more posts" button. Do you want infinite scroll instead?
