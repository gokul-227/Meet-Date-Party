# Log: Phase 2-3 design system (2026-12-06)

Agent scope: `src/app/*.css`, shell/header, `src/components/ui/*`, public page layouts. Not committed, not deployed.
Resumed once after an API rate limit; all files were re-read before editing.

## Phase 2 docs
- `docs/design/INFORMATION_ARCHITECTURE.md`: current nav map, proposed nav (existing features only), 15 journeys with status and friction.
- `docs/design/INTERACTION_PATTERNS.md`: confirmation, validation, feedback, progress, empty, error, navigation, touch, theme, gates.

## Phase 3 tokens
- New `src/app/tokens.css` is the single source of truth (moved out of `globals.css`, which now `@import`s it). Added
  weights, line heights, `--space-0/9/10`, `--radius-xs/xl`, `--border-strong`, `--info(-soft)`, `--tap-min`, control
  heights, breakpoints (reference), motion (zeroed under reduced motion), z-index scale. Legacy `--mdp-*`, `--ink`, etc. kept as aliases.
- Contrast fixes (light): `--text-3` #6a6d71, `--brand-text`/`--focus-ring` #cc1240, `--success` #14773a, `--warning` #a14a06; all text tokens now >= 4.5:1 on surface and canvas in both themes (table in DESIGN_TOKENS.md).
- Docs: `docs/design/DESIGN_SYSTEM.md`, `DESIGN_TOKENS.md`, `COMPONENT_GUIDELINES.md`, `RESPONSIVE_GUIDELINES.md`; `docs/DESIGN_SYSTEM.md` is now a pointer; REDESIGN.md token path updated.

## Primitives (audit: Button, IconButton, Card, Avatar, Badge, Tabs, Skeleton, EmptyState, Modal, FormField already existed)
- Button: `loading` (spinner, aria-busy, disabled) and `selected` (aria-pressed); `.ui-btn--danger`; 44px on coarse pointers.
- Modal: per-instance `useId` title id (was a fixed id).
- New: `inputs.tsx` (Input, Textarea, Select, Switch), `error-state.tsx`, `confirm-dialog.tsx` (ConfirmDialog, ConfirmProvider, useConfirm), `toast.tsx` (ToastProvider, useToast), `public-header.tsx`.
- Providers are not mounted yet (shell file is shared); Phase 4: wrap shell content in `<ToastProvider><ConfirmProvider>`.

## Shell / CSS fixes
| Issue | Fix | File |
| --- | --- | --- |
| LIVE-001 | `minmax(min(Npx,100%),1fr)` grids; `.ttd-hero` width 100% (aspect-ratio + min-height widened it to 332px) | things-to-do/things-to-do.css |
| LIVE-002 | min-width 0 / max-width 100% on city head, bar; single-column head and wrapping actions under 420px | discovery-events.css |
| LIVE-003, 014 | header buttons 44px under 900px, brand shrinks, collapses to the mark under 420px; footer links 28px tall | social.css, things-to-do.css |
| LIVE-004 | signed-out "+" now has visually hidden "Create" text; signed-in button gets aria-haspopup="menu" | discovery/shell-widgets.tsx |
| LIVE-005 | already fixed in source (`ev-row-thumb` is aria-hidden, tabIndex -1); verified no change needed | discovery/ev-list.tsx |
| LIVE-006 | hidden SEO copy uses h2; space before "Official" badge | seo-summary.tsx, discovery/communities.tsx |
| LIVE-007 | `ROUTE_TITLES` fallback in `generateMetadata` (login, register, creators, home, settings, ...); 404 already titled | app/[[...slug]]/page.tsx |
| LIVE-013 | phone event pages: sign-up strip hidden, ticket bar replaces bottom tab bar; fixed chrome 13% at 390x844 | discovery-events.css |
| LIVE-016 | legal and things-to-do layouts use server-rendered `PublicHeader` (same brand, search, round buttons) | (legal)/layout.tsx, things-to-do/layout.tsx, ui.css |

## Verification
- `npm run typecheck` clean; `npm run lint` 0 errors (23 warnings, none in files touched here); `npm test` 43 files / 528 tests pass; `npm run build` succeeds.
- `node tests/phase3-screens.mjs` against `npm run dev` (port 3100): 7 pages x 4 widths x 2 themes = 56 screenshots in `.screenshots/phase3/`, 0 horizontal overflow, 0 header overlaps, exactly one h1 on each, page-specific titles. Needed `CHROME_EXECUTABLE` pointing at the cached Chrome for Testing 1255 (the bundled headless shell 1194 is not installed).

## Handoffs
- Settings agent: add `<ThemeToggle />` to `/settings` (exists in account menu, drawer, landing and public footer only).
- Page owners (Phase 4): replace `confirm(` in communities, go-together, ev-manage, soc-stories, admin/sources with `useConfirm`.
- Dating agent: map `--dating-*` variables onto tokens.
