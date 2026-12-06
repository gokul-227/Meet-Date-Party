# Responsive guidelines (spec 8.9)

## Breakpoints (max-width, matching existing CSS)

| Width | Name | Shell behaviour |
| --- | --- | --- |
| 1300+ | 2xl | Top bar with centre icon tabs, left sidebar, right rail |
| 1100-1299 | xl | Right rail collapses first (1260) |
| 900-1099 | lg | Left sidebar becomes the Menu drawer |
| under 900 | md | Centre tabs hide; **bottom tab bar** appears (`--mdp-bottom-bar-h` 56px + safe area); search becomes an icon; header buttons become 44px |
| under 600 | sm | City selector moves into the drawer; feed cards go edge to edge |
| under 420 | xs | Brand collapses to the heart mark so header controls never overlap |
| under 380 | xxs | Messages button hides from the top bar |

## Rules

1. **No horizontal overflow** at 320px. Grids use `minmax(min(<n>px, 100%), 1fr)`; flex children that hold text get `min-width: 0`; boxes with `aspect-ratio` and `min-height` also need `width: 100%` (LIVE-001 root cause).
2. **Scrolling rows are deliberate**: tab bars, chip rows and filter pills may scroll horizontally inside themselves (`overflow-x: auto; scrollbar-width: none`), never the page.
3. **Touch targets**: 44x44px for primary controls on touch layouts (`--tap-min`), at least 4px gap; 24px absolute minimum for inline links.
4. **Fixed chrome budget**: fixed or sticky bars together take at most about 15% of a phone viewport. On event pages the ticket bar replaces the bottom tab bar and the sign-up strip hides (LIVE-013: 13% at 390x844).
5. **Fixed bottom elements** offset by `var(--mdp-bottom-bar-h)` plus `env(safe-area-inset-bottom)`.
6. **Images** set `max-width: 100%` and an aspect ratio; `object-fit: cover` for artwork.
7. **Dialogs** fit `min(500px, 100vw - 24px)` and scroll inside.
8. **Tables** scroll inside their container (`.mdp-main table { overflow-x: auto }`).

## Testing

`node tests/phase3-screens.mjs` (dev server on port 3100; set `CHROME_EXECUTABLE` if the bundled Playwright browser is missing)
screenshots `/`, `/discover`, `/events`, an event, `/things-to-do/barcelona-es`, `/about`, `/login` at 1440, 768, 390 and 320
in light and dark into `.screenshots/phase3/`, and fails on page-level horizontal overflow or a header Search/+ overlap.
