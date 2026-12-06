# Design tokens

Single source of truth: **`src/app/tokens.css`** (imported first by `src/app/globals.css`). Every value below is a CSS
custom property on `:root`; the dark palette overrides colour and shadow tokens under
`@media (prefers-color-scheme: dark) :root:not([data-theme="light"])` and `:root[data-theme="dark"]`.
Do not hard-code hex values in component CSS.

## Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--canvas` | #f0f2f5 | #18191a | page background |
| `--surface` | #ffffff | #242526 | cards, bars |
| `--surface-raised` | #ffffff | #2f3031 | menus, popovers |
| `--surface-2` | #f0f2f5 | #3a3b3c | inputs, hover inside cards |
| `--surface-3` | #e4e6eb | #4e4f50 | grey buttons, round icon buttons |
| `--surface-hover` | #f2f2f2 | #3a3b3c | row hover |
| `--overlay` | rgba(0,0,0,.55) | rgba(0,0,0,.7) | scrims |
| `--text-1` | #050505 | #e4e6eb | primary text |
| `--text-2` | #65676b | #b0b3b8 | secondary text, meta |
| `--text-3` | #6a6d71 | #a3a6ab | tertiary text, placeholders |
| `--text-inverse` | #ffffff | #050505 | text on `--text-1` (toasts) |
| `--divider` / `--divider-soft` | #ced0d4 / #e4e6eb | #3e4042 / #3a3b3c | lines (decorative) |
| `--border-strong` | #828589 | #7c7f84 | form control outlines (3:1) |
| `--brand` | #e11d48 | #e11d48 | filled brand buttons, marks |
| `--brand-hover` / `--brand-pressed` | #be123c / #9f1239 | same | states |
| `--brand-text` | #cc1240 | #fb7185 | brand-coloured text, links, icons |
| `--brand-soft` / `--brand-soft-text` | #ffe4e6 / #be123c | rose 20% / #fda4af | selected tint |
| `--on-brand` | #ffffff | #ffffff | text on `--brand` |
| `--focus-ring` | #cc1240 | #fb7185 | focus outlines |
| `--success`, `--warning`, `--danger`, `--info` | #14773a, #a14a06, #c81e1e, #1d4ed8 | #4ade80, #fbbf24, #f87171, #93c5fd | status text and icons |
| `--*-soft` | tints | 18-20% tints | status backgrounds |
| `--success-solid` / `--on-success` | #15803d / #fff | same | filled success buttons |
| `--online` | #31a24c | same | presence dot (non-text) |

Phase 3 changed four light values to pass AA on `--canvas` as well as `--surface`: `--text-3` #6f7276 to #6a6d71,
`--brand-text` #e11d48 to #cc1240, `--success` #15803d to #14773a, `--warning` #b45309 to #a14a06. `--brand` itself is unchanged.

### Contrast (WCAG 2.x, computed with the relative-luminance formula)

Normal text needs 4.5:1; UI component outlines need 3:1.

| Pair | Light on surface / canvas | Dark on surface / canvas |
| --- | --- | --- |
| `--text-1` | 20.38 / 18.17 | 12.30 / 14.10 |
| `--text-2` | 5.67 / 5.05 | 7.30 / 8.37 |
| `--text-3` | 5.20 / 4.64 | 6.29 / 7.21 |
| `--brand-text` | 5.63 / 5.02 | 5.71 / 6.54 |
| `--success` | 5.63 / 5.02 | 8.81 / 10.10 |
| `--warning` | 6.00 / 5.35 | 9.20 / 10.55 |
| `--danger` | 5.74 / 5.12 | 5.55 / 6.36 |
| `--info` | 6.70 / 5.98 | 8.52 / 9.76 |
| `--brand-soft-text` on `--brand-soft` | 5.24 | 8.12 on surface |
| `--on-brand` on `--brand` | 4.70 | 4.70 |
| `--on-success` on `--success-solid` | 5.02 | 5.02 |
| `--border-strong` (non-text, 3:1) | 3.71 / 3.31 | 3.82 / 4.38 |

Known limit: secondary text on `--surface-3` (grey buttons) is 4.54 light but 3.90 dark for `--text-2`; buttons use `--text-1` on `--surface-3`, so do not put `--text-2/3` on `--surface-3`.

## Typography

| Token | Value | Use |
| --- | --- | --- |
| `--font` | system-ui stack | everything |
| `--font-mono` | ui-monospace stack | codes, IDs |
| `--fs-display` | 32px | landing hero only |
| `--fs-h1` | 24px | page titles (heroes may clamp up to 34px) |
| `--fs-h2` | 20px | section headings, dialog titles |
| `--fs-h3` | 17px | card headings |
| `--fs-body` | 15px | body, buttons, inputs, nav |
| `--fs-meta` | 13px | metadata, labels in dense rows |
| `--fs-small` | 12px | captions, hints, errors |
| `--fs-xs` | 11px | badges only |
| `--fw-regular/medium/semibold/bold` | 400/500/600/700 | body / links / labels, buttons / headings |
| `--lh-tight/body/relaxed` | 1.2 / 1.34 / 1.5 | headings / UI / long-form (legal, descriptions) |

## Spacing (4px grid)

`--space-0..10` = 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64px.

## Shape and elevation

Radii: `--radius-xs` 4, `--radius-sm` 6 (buttons, inputs), `--radius-card` 8, `--radius-lg` 12 (sheets, heroes), `--radius-xl` 16, `--radius-pill` 999.
Elevation: level 0 `--shadow-none`; level 1 `--shadow-card` (cards); level 2 `--shadow-bar` (sticky bars); level 3 `--shadow-pop` (menus, dialogs, toasts).

## Sizing

`--tap-min` 44px (touch targets), `--control-h` 40px, `--control-h-sm` 32px, shell metrics `--topbar-h` 56, `--sidebar-w` 300, `--rail-w` 300, `--feed-w` 680, `--mdp-bottom-bar-h` (0, or 56px plus safe area under 900px; 0 on phone event pages).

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
| `--mdp-night` | #18191a (fixed dark, used for dark-only media frames) |

The dating module (`src/app/dating.css`) defines its own `--dating-*` variables on `.dating-app`; it is owned by the dating agent and should map onto these tokens in Phase 4.
