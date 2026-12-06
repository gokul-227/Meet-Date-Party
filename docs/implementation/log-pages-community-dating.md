# Wave 3: communities, go-together, groups and dating UI

Not committed or deployed. No business logic, matching/ranking, payments, API or route changes.

## Changes

| Area | Change | Files |
|---|---|---|
| Split (no behaviour change) | `communities.tsx` (1062 lines) is now a 42-line router plus `community/{types,discover,new-community,community-page,discussion,members,events,my-groups}`. `ReactionBar` is still re-exported from `./communities`. | `src/components/discovery/communities.tsx`, `src/components/discovery/community/*` |
| Split (no behaviour change) | `go-together.tsx` (1244 lines) is now a 58-line router plus `outing/{types,cards,hub,outing-form,profile-settings,event-companions,outing-detail}`. `OutingCard`, `PersonCard`, `Outing`, `Person` and `ProfileSettings` are still exported from `./go-together`. Done mechanically (whole top-level declarations moved and imports pruned), so the code is identical. | `src/components/discovery/go-together.tsx`, `src/components/discovery/outing/*` |
| Community header | Only the avatar overlaps the cover now. Long names used to run onto the image at 390/320. | `src/app/discovery-social.css` (the `.soc-hero` rules are used only by the community page) |
| Dating confirm | The dating `Confirm` (end match, block, delete dating profile) now uses the shared `ConfirmDialog`. It gets the danger style, a focus trap, Escape to close, and a busy state. Callers are unchanged. | `src/components/dating/dating-app.tsx` |
| Dating contrast (axe serious) | The prompt eyebrow and the "Like or comment" button were 4.17:1 in dark (`--brand-text` on `--surface-2`). They now use `--brand-soft-text`. | `src/app/dating.css` |
| Dating tokens | `dating.css` already reads only shared tokens (it defines no colour variables of its own). The only literal colours left are the white/black overlays on photos, which should look the same in both themes. | none |

The existing states were checked and kept: loading (Skeleton / `ProfileCardSkeleton` / `ListSkeleton`), empty (`Empty`), error with retry (`ErrorBox` / `LoadError`) and success. The community page has one h1 (LIVE-006 was already fixed) and the confirms in these modules already used `useConfirm`.

## Verification

- Sweep script: `.screenshots/wave3-community-dating/sweep.mjs`. It is local-only. It links two seeded shared users (`w3_dater` linked to synthetic `alex@pairly.test`, and `w3_datadmin` with ADMIN role linked to `admin@pairly.test`) through `identity_links`, then signs both in with a login code. It visits 25 routes at 1440/768/390/320 in light and dark, checks page overflow and the h1 count, runs axe at 1440 and 390, and saves screenshots. Setup: `npm run dating:seed`, plus the dating service on :3089 with `UNIFIED_DATABASE_URL` pointing at the local shared DB.
- Screenshots: `.screenshots/wave3-community-dating/` (reviewed: discover, community, outing, light and dark).
- In the first run, many routes returned 500 with an empty document (the dev server was recompiling edits from parallel agents). They load fine when checked again with curl. The off-screen items the sweep reported at 390/320 are inside horizontally scrolling tab and chip rows; scrollWidth equals the viewport on every page.
- Full sweep (200 page loads): 151 returned 200 with 0 axe serious/critical issues and no page overflow. 13 were the expected 404s (the community-404 check and `/dating/admin`). 36 returned 500 in a single burst during the 1440-light pass, while other agents' edits broke the shared dev server. Those same routes passed in the other width/theme passes.
- `/dating/admin` returns 404 on the 3100 dev host. The proxy serves it only on the admin host (that is by design).
- typecheck: one error in `src/components/account/settings.tsx:281`, which belongs to another agent; none in these files. typecheck:dating passes. Lint: 0 errors (warnings existed before). `npm test`: 566/566. `test:dating`: 43/43. `next build`: fails in `src/lib/seo.ts` (`loadOrganizer` is not exported), which is another agent's work in progress; it is not in these files.

## Page tracker

| Route | Split | States | axe serious/critical | 1440/768/390/320 light and dark |
|---|---|---|---|---|
| `/communities` | yes | ok | 0 | x |
| `/communities/[slug]` | yes | ok | 0 | x (header fix) |
| `/communities/new`, `/groups`, `/networking` | yes | ok | 0 | x |
| `/go-together`, `/go-together/new`, `/go-together/settings`, `/go-together/event/[id]`, `/outings/[id]` | yes | ok | 0 | x |
| `/dating/discover` | n/a | ok | fixed (contrast) | x |
| `/dating/likes`, `/matches`, `/messages`, chat | n/a | ok | 0 | x |
| `/dating/profile`, `/profile/edit`, `/preferences`, `/notifications` | n/a | ok | 0 | x |
| `/dating/safety`, `/account` | n/a | ok, dialogs now on `ConfirmDialog` | 0 | x |
| `/dating/plans`, `/settings` | n/a | ok (display only) | 0 | x |
| `/dating/admin` | n/a | admin host only | not reachable on dev host | - |

## QUESTIONS FOR OWNER

1. The dating confirm dialogs now put initial focus on the (red) Confirm button, which is the standard for the shared primitive. Before, focus started on Cancel. Should destructive dialogs default to Cancel across the whole site?
2. `dating-app.tsx` is still about 2500 lines. Should it be split the same way in a later wave? The Vite copy (CODE-003) is still a duplicate.
