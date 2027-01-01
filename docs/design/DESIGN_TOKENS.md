# Design tokens

Single source of truth: **`src/app/tokens.css`** (imported first by `src/app/globals.css`). Every value below is a CSS
custom property on `:root`; the dark palette overrides colour and shadow tokens under
`@media (prefers-color-scheme: dark) :root:not([data-theme="light"])` and `:root[data-theme="dark"]`.
Do not hard-code hex values in component CSS.

## Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--canvas` | #f0f2f5 | #1c1c1d | page background |
| `--surface` | #ffffff | #252728 | cards, bars |
| `--surface-raised` | #ffffff | #2f3031 | menus, popovers |
| `--surface-2` | #f0f2f5 | #3a3b3c | inputs, hover inside cards |
| `--surface-3` | #e4e6eb | #4e4f50 | grey buttons, round icon buttons |
| `--surface-hover` | #f2f2f2 | #3a3b3c | row hover |
| `--overlay` | rgba(0,0,0,.55) | rgba(0,0,0,.7) | scrims |
| `--text-1` | #080809 | #e4e6eb | primary text |
| `--text-2` | #65686c | #b0b3b8 | secondary text, meta |
| `--text-3` | #65686c | #a3a6ab | tertiary text, placeholders |
| `--text-inverse` | #ffffff | #080809 | text on `--text-1` (toasts) |
| `--divider` / `--divider-soft` | #ced0d4 / #e4e6eb | #3e4042 / #3a3b3c | lines (decorative) |
| `--border-strong` | #828589 | #7c7f84 | form control outlines (3:1) |
| `--brand` | #e4004f | #e4004f | filled brand buttons, marks (party pink-red) |
| `--brand-gradient` | pink → red → orange | same | hero and cover areas only, never behind small text |
| `--brand-gradient-strong` | #d1006b → #e4004f → #c93a0a | same | the create button (white text 4.8:1+ at every stop) |
| `--brand-hover` / `--brand-pressed` | #c4003f / #a80036 | #d6004a | states |
| `--brand-text` | #c0003f | #ff6b98 | brand-coloured text, links, icons, event dates |
| `--brand-soft` / `--brand-soft-text` | #fff0f4 / #b8003c | pink 24% / #ff8fb1 | selected tint |
| `--on-brand` | #ffffff | #ffffff | text on `--brand` |
| `--focus-ring` | #c0003f | #ff6b98 | focus outlines |
| `--success`, `--warning`, `--danger`, `--info` | #14773a, #a14a06, #c81e1e, #1d4ed8 | #4ade80, #fbbf24, #f87171, #93c5fd | status text and icons |
| `--*-soft` | tints | 18-20% tints | status backgrounds |
| `--success-solid` / `--on-success` | #15803d / #fff | same | filled success buttons |
| `--online` | #31a24c | same | presence dot (non-text) |

### Contrast (WCAG 2.x, computed with the relative-luminance formula)

Normal text needs 4.5:1; UI component outlines need 3:1.

| Pair | Light on surface / canvas | Dark on surface / canvas |
| --- | --- | --- |
| `--text-1` | 20.02 / 17.85 | 12.02 / 13.64 |
| `--text-2` | 5.60 / 4.99 | 7.14 / 8.10 |
| `--text-3` | 5.60 / 4.99 | 6.14 / 6.97 |
| `--brand-text` | 6.34 / 5.65 | 5.58 / 6.33 |
| `--success` | 5.63 / 5.02 | 8.61 / 9.77 |
| `--warning` | 6.00 / 5.35 | 8.99 / 10.20 |
| `--danger` | 5.74 / 5.12 | 5.42 / 6.16 |
| `--info` | 6.70 / 5.98 | 8.32 / 9.44 |
| `--border-strong` | 3.71 / 3.31 | 3.73 / 4.24 |
| `--brand-soft-text` on `--brand-soft` | 6.13 | 6.14 |
| `--on-brand` on `--brand` | 4.76 | 4.76 |
| `--on-success` on `--success-solid` | 5.02 | 5.02 |

Use primary text on grey buttons.

**Accent and danger are both reds.** Destructive buttons, error messages and failed states must carry an icon (e.g. trash, alert) and plain words ("Delete", "Couldn't save"), never colour alone. `--danger` stays a true red (#c81e1e) and the accent a pink-red.

Places CSS cannot reach (e-mails, share images, the manifest and theme colour) read `src/lib/brand-colors.ts`; `tests/brand-colors.test.ts` keeps it in step with this file. The dark blue tint ratios assume a card background.

## Typography

| Token | Value | Use |
| --- | --- | --- |
| `--font` | system-ui stack | everything |
| `--font-mono` | ui-monospace stack | codes, IDs |
| `--fs-display` | 24px | display |
| `--fs-h1` | 24px | page titles |
| `--fs-h2` | 20px | section headings, dialog titles |
| `--fs-h3` | 17px | card headings |
| `--fs-body` | 15px | body, buttons, inputs, nav |
| `--fs-meta` | 13px | metadata, labels in dense rows |
| `--fs-small` | 13px | captions, hints, errors |
| `--fs-xs` | 11px | badges only |
| `--fw-regular/medium/semibold/bold` | 400/500/600/700 | body / links / labels, buttons / headings |
| `--lh-tight/body/relaxed` | 1.2 / 1.34 / 1.5 | headings / UI / long-form (legal, descriptions) |

## Spacing (4px grid)

`--space-0..10` = 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64px.

## Shape and elevation

Radii: `--radius-xs` 4, `--radius-sm` 6 (buttons, inputs), `--radius-card` 8, `--radius-lg` 12 (sheets, heroes), `--radius-xl` 16, `--radius-pill` 999.
Elevation: level 0 `--shadow-none`; level 1 `--shadow-card` (cards); level 2 `--shadow-bar` (sticky bars); level 3 `--shadow-pop` (menus, dialogs, toasts).

## Sizing

`--action-h` 36px on desktop and 44px through 900px, `--tap-min` 44px (touch targets), `--control-h` 40px, `--control-h-sm` 32px, shell metrics `--topbar-h` 56, `--sidebar-w` 300, `--rail-w` 300, `--feed-w` 680, `--mdp-bottom-bar-h` (0, or 56px plus safe area under 900px).

## Breakpoints

CSS variables cannot be used in `@media`, so `--bp-*` are documentation only; write the literal value.
`--bp-xs` 380, `--bp-sm` 600, `--bp-md` 760, `--bp-lg` 900 (shell switches to bottom bar), `--bp-xl` 1100 (left sidebar), `--bp-2xl` 1300. Always max-width queries, matching existing CSS.

## Motion

`--dur-instant` 80ms, `--dur-fast` 120ms, `--dur-base` 200ms, `--dur-slow` 320ms; `--ease-standard`, `--ease-out`, `--ease-in`.
Under `prefers-reduced-motion: reduce` all durations become 0ms.

## Z-index

`--z-base` 0, `--z-raised` 1, `--z-sticky` 20, `--z-header` 40, `--z-dropdown` 60, `--z-overlay` 100, `--z-toast` 200, `--z-max` 300.
Existing CSS still uses literal values that match this scale (20, 40-50, 60, 100, 200, 300); migrate when touching a rule.

## Legacy aliases

These resolve to tokens so older CSS follows the theme. Do not use them in new code.

| Legacy | Token |
| --- | --- |
| `--ink`, `--mdp-ink` | `--text-1` |
| `--muted`, `--mdp-muted` | `--text-2` |
| `--violet`, `--mdp-blue` | `--brand-text` |
| `--rose`, `--mdp-pink` | `--brand` |
| `--rose-dark` | `--brand-hover` |
| `--border`, `--line`, `--mdp-line` | `--divider-soft` |
| `--cream` | `--canvas` |
| `--mdp-canvas` | `--surface-2` |
| `--mdp-panel` | `--surface` |
| `--radius`, `--mdp-radius` | `--radius-card` |
| `--mdp-shadow` | `--shadow-card` |
| `--mdp-night` | #1c1c1d (fixed dark, used for dark-only media frames) |

The integrated dating screens inherit the application tokens. The separately built dating client keeps its palette in `modules/dating/src/client/styles.css`.

## Visual layer (2027-01)
- `--hero-gradient` (3 stops, white text 4.5:1 at each) for hero heads; `--hero-gradient-vivid` and `--night-gradient` are decorative only.
- `--head-tint` + `--head-glow` + `--head-border`: page heads with a `HeadArt` drawing (artwork.css, `header:has(> .head-art)`).
- `--cat-{pink,orange,violet,blue,green,amber}-{soft,fg,grad}`: six category colours; `fg` is AA on `soft` and on white.
- `--shadow-hover`: cards that lift on hover.
