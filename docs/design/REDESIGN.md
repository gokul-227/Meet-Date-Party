# Redesign guide (Phase 1: foundation)

The site now uses a social-app layout: a fixed top bar, a left shortcut sidebar, a centre column and a right rail.
We borrow **layout patterns only**. Never use another network's name, logo, blue or icons. Brand colour is rose.
Icons come from `lucide-react`.

## 1. Tokens (`src/app/tokens.css`, see docs/design/DESIGN_TOKENS.md)

Every colour, radius, shadow, space and font size is a CSS variable. Light is the default. Dark applies through
`prefers-color-scheme` unless the user picked a theme (`<html data-theme="light|dark">`, set before first paint by the
inline script in `app/layout.tsx` and by the toggle in the account menu; stored in `localStorage.mdp_theme`).
**Never hard-code a hex value in page CSS**: use a token, so both themes keep working.

| Group | Tokens |
| --- | --- |
| Surfaces | `--canvas` (page grey), `--surface` (cards), `--surface-raised` (menus), `--surface-2` (inputs, hover in cards), `--surface-3` (grey buttons), `--surface-hover`, `--overlay` |
| Text | `--text-1`, `--text-2` (meta), `--text-3`, `--text-inverse` |
| Lines | `--divider`, `--divider-soft` |
| Brand | `--brand` (backgrounds), `--brand-hover`, `--brand-pressed`, `--brand-text` (brand-coloured text/icons, AA in both themes), `--brand-soft` + `--brand-soft-text` (tint), `--on-brand`, `--focus-ring` |
| Status | `--success`, `--warning`, `--danger` and `-soft` tints, `--online` |
| Shape | `--radius-sm` 6, `--radius-card` 8, `--radius-lg` 12, `--radius-pill` 999, `--shadow-card`, `--shadow-pop`, `--shadow-bar` |
| Space | `--space-1`..`--space-8` = 4, 8, 12, 16, 20, 24, 32, 40px |
| Type | `--font` (system-ui stack), `--fs-body` 15, `--fs-meta` 13, `--fs-small` 12, `--fs-h3` 17, `--fs-h2` 20, `--fs-h1` 24 |
| Shell | `--topbar-h` 56, `--sidebar-w`, `--rail-w`, `--feed-w` 680, `--mdp-bottom-bar-h` (0, or the bottom tab bar height under 900px) |
| Success fill | `--success-solid`, `--success-solid-hover`, `--on-success` (filled success buttons) |

Old variable names (`--mdp-blue`, `--mdp-ink`, `--rose`, `--violet`, `--muted`, ...) are aliases of these tokens so
legacy CSS follows the theme. Prefer the new names in new code. Rule of thumb: text uses `--brand-text`, filled
buttons use `--brand`.

## 2. App shell (`src/components/social-shell.tsx`, styles in `src/app/social.css`)

```tsx
<SocialShell user={me} activeRoute={route} layout="wide">{page}</SocialShell>
```

- `layout="feed"`: 680px centre column plus the right rail (default for `/home`, `/feed`). Pass `rightRail` to replace
  the default rail (`shell-rail.tsx`: upcoming events, suggested communities, contacts).
- `layout="wide"`: default for every other route. Wide content (max 1180px), no right rail. Use for grids, lists and
  detail pages.
- `layout="full"`: no sidebars, no padding (maps, chat, wizards).
- Breakpoints: rail hides under 1300px; sidebar becomes a drawer (menu button) under 1100px; under 900px the centre
  tabs give way to the bottom tab bar; under 600px feed cards go edge to edge and the city picker moves into the menu.
- Top-bar tabs: Home `/home`, Events `/events`, Discover places `/discover` (also active for venues, nightlife,
  cities), Dating `/dating/*`, Go Together `/go-together`, Communities `/communities` (also groups, networking).
- Fixed bottom bars on phones (sticky RSVP/CTA bars) must use `bottom: var(--mdp-bottom-bar-h)` so they sit above the
  shell's bottom tab bar instead of under it.
- Global input/textarea/select base rules use `:where()` (zero specificity), so a page's own class selector always
  wins. Style page inputs with a class, never with `!important`.
- Do not render your own page-level top bar or bottom nav. Put a page title in a `Card` or a `<header>` as the first
  child of the page (`.mdp-main > header` is styled).

## 3. Primitives (`src/components/ui`, import from `@/components/ui`)

Styles: `src/components/ui/ui.css` (loaded once in `app/layout.tsx`). Class prefix `ui-`.

| Component | Use |
| --- | --- |
| `Card` (`pad`, `as`) / `CardTitle` (`action={{label, href}}`) / `CardHeader` (avatar, name, meta, `menu`) | Every content block sits in a card. |
| `Button` variants `primary`, `secondary` (grey), `soft` (rose tint), `ghost`, `success`, `icon`; sizes `sm`, `md`, `lg`; `block`; `icon={<Icon/>}`; `href` renders a link | One primary button per area. Icon-only buttons need `aria-label` (or use `IconButton label=...`). |
| `Pill` / `Chip` (`active` sets `aria-pressed`, `href`), `PillRow`, `Badge` (`brand`, `danger`) | Filters, tags, counts. |
| `Tabs` (`items`, `value`, `onChange`, `label`, `capitalize`; items with `href` render route tabs) | Section tabs with the rose underline. |
| `Avatar` (`user`, `size`, `online`, `ring`, `labelled`) | Initials fallback, green online dot. Decorative unless `labelled`. |
| `Composer` (`user`, `href` or `onOpen`, `actions`) | "What's on your mind?" box. |
| `FeedPost` (`author`, `authorHref`, `meta`, `text`, `media`, counts, `liked`, `onLike`, `onComment`, `onShare`, `menu`, children) and `shareLink(url)` | Any post-like item (posts, community posts, reviews). |
| `EventCard` (`event`, `rsvp`, `onRsvp`) | Event grids: cover with date badge, title, venue, Interested/Going. Use inside a CSS grid. |
| `Skeleton`, `PostSkeleton`, `ListSkeleton` | Loading states (never plain "Loading..." text). |
| `EmptyState` (`icon`, `title`, children, `action`, `actions` node slot, `headingLevel` 2-4) | Empty lists and zero results. Body is a `div`, so children may contain paragraphs and links. |
| `CoverHeader` (`coverUrl`, `avatar` user or node, `avatarShape` `round`/`square`, `title`, `meta`, `actions`, `tabs`, `headingLevel`) | Profile, group, venue, organiser and event headers: cover, overlapping avatar, actions, optional `<Tabs/>` row. |
| `FormField` (`label`, `hint`, `error`, `required`, render-prop child gets `id`/aria props) / `FormCheckbox` (`label`, `hint`, input props) | Labelled form controls with hint and error wiring; checkbox rows. |
| `Modal` (`open`, `onClose`, `title`, `footer`) | Native `<dialog>`: focus trap, Escape and backdrop close. |
| `Dropdown` (`trigger`, `items`) | Overflow and option menus; arrow keys, Escape and outside click close. |
| `ThemeToggle` / `useTheme` | System / Light / Dark control. |

Reference implementations: `src/components/experience.tsx` (Home feed: stories, `Composer`, `FeedPost`,
`PostSkeleton`, `EmptyState`) and `src/components/landing.tsx` (logged-out split page).

## 4. Rules for page agents

1. Wrap blocks in `Card`; page background is `--canvas`. Gaps between cards are 16px (8px on phones).
2. Use tokens only; check the page in light and dark, at 1440px, 1024px and 390px.
3. Keep data fetching, forms and auth untouched; restyle markup around it.
4. Visible focus (`:focus-visible` ring is global), labels on inputs, `aria-label` on icon buttons, AA contrast.
5. Keep SEO: do not remove `SeoSummary` or metadata exports.
6. Delete the page's old ad-hoc CSS when you replace it, and mark the page done below.

## 5. Page checklist

Status: **done** = rebuilt on the new shell and primitives. **themed** = picks up the tokens and shell automatically but
still uses its old markup, so it still needs a page-level restyle.

| Route | File / component | Status |
| --- | --- | --- |
| `/` (logged out; signed-in visitors go to `/home`) | `app/[[...slug]]/page.tsx` -> `components/landing.tsx` | done |
| `/home`, `/feed` | `components/experience.tsx` (+ `discovery/home-extras.tsx`) | done |
| `/bookmarks` | `pages/bookmarks-page.tsx` (posts use `FeedPost`) | done |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/complete-profile` | `experience.tsx` auth panel | themed |
| `/explore`, `/creators`, `/search` | `pages/creators-page.tsx` | done |
| `/:username`, `/:username/posts`, `/:username/media` | `pages/profile-page.tsx` (local cover header) + `discovery/creator-extras.tsx` | done |
| `/notifications` | `pages/notifications-page.tsx` | done |
| `/messages`, `/creator/messages` | `pages/messages-page.tsx` | done |
| `/subscriptions`, `/settings` | `experience.tsx` + `workspace-forms.tsx` | done |
| `/creator/dashboard`, `/creator/posts`, `/creator/posts/new`, `/creator/subscribers`, `/creator/earnings`, `/creator/analytics`, `/creator/settings` | `experience.tsx` + `workspace-forms.tsx` | done |
| `/admin`, `/admin/users`, `/admin/creators`, `/admin/reports`, `/admin/content`, `/admin/transactions` | `experience.tsx` (`AdminPanel`) | done |
| `/admin/<module>` (dating, events, sources, imports, moderation, ...) | `components/admin/console.tsx` | done |
| `/discover`, `/discover/search`, `/cities/*` | `discovery/discover.tsx` | done |
| `/events`, `/events/*`, `/organizers/*`, `/artists/*` | `discovery/events.tsx`, `ev-*.tsx` | done |
| `/nightlife/*` | `discovery/nightlife.tsx` | done |
| `/venues/*` | `discovery/venues.tsx`, `map.tsx` | done |
| `/go-together/*`, `/outings/*` | `discovery/go-together.tsx` | done |
| `/communities/*`, `/groups/*`, `/networking/*` | `discovery/communities.tsx` | done |
| `/videos`, `/saved`, `/chats` | `discovery/social.tsx`, `soc-*.tsx` | done |
| `/dating/*` | `app/dating/[[...slug]]/page.tsx` -> `components/dating/*` (`dating.css`) | done |
| `/about`, `/terms`, `/privacy`, `/impressum`, `/contact` | `app/(legal)/*` | themed |
| 404 / errors / loading | `app/not-found.tsx`, `error.tsx`, `global-error.tsx`, `loading.tsx` (`states.css`) | themed |

Module side nav (`discovery/soc-nav.tsx` `ModuleLayout`): item `icon` takes a lucide element (`<Compass size={20} />`), not an emoji.
