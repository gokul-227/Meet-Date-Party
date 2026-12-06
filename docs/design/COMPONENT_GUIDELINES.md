# Component guidelines

Primitives live in `src/components/ui/` and are exported from `src/components/ui/index.ts`. Styles: `src/components/ui/ui.css`
(imported once in `app/layout.tsx`). All read tokens only. Phase 3 adopted them in the shell; page adoption is Phase 4.

## States every interactive primitive supports

| State | How it looks | How it is expressed |
| --- | --- | --- |
| Hover | one step darker surface (`--divider` on grey, `--brand-hover` on brand) | `:hover` |
| Focus-visible | 2px `--focus-ring` outline, 2px offset (global rule in globals.css) | `:focus-visible` |
| Active | scale(0.97) and `--brand-pressed` | `:active` |
| Disabled | 50% opacity, `not-allowed` cursor | `disabled` / `aria-disabled` |
| Loading | spinner replaces the icon, `aria-busy`, disabled | `loading` prop |
| Error | `--danger` border and message under the field | `error` prop (`aria-invalid`, `aria-describedby`) |
| Selected | `--brand-soft` background, `--brand-soft-text` | `selected` prop (`aria-pressed`) / `aria-selected` / `aria-current` |

## Inventory

| Primitive | File | Notes |
| --- | --- | --- |
| `Button` | button.tsx | Variants primary, secondary, soft, ghost, success, icon; sizes sm/md/lg; `block`, `icon`, `loading`, `selected`, `href` (renders a Link). Add `className="ui-btn--danger"` for destructive. 44px tall on coarse pointers. |
| `IconButton` | button.tsx | `label` is **required** and becomes `aria-label` and tooltip. Use for every icon-only control. |
| `Input`, `Textarea`, `Select` | inputs.tsx | Labelled controls with `hint`, `error`, `required`. Built on `FormField`. |
| `Switch` | inputs.tsx | Checkbox with `role="switch"`; label left, track right; 44px row. |
| `FormField`, `FormCheckbox` | form-field.tsx | Low-level label/hint/error wiring for custom controls (render-prop). |
| `Card`, `CardHeader`, `CardTitle` | card.tsx | Surface + level-1 shadow + 8px radius. |
| `Avatar` | avatar.tsx | Image or initials, sizes, optional ring; always has alt text from the user name. |
| `Badge`, `Pill`, `Chip`, `PillRow` | pill.tsx | Counts and tags; chips are toggle buttons with `aria-pressed`. |
| `Tabs` | tabs.tsx | `role="tablist"`, arrow-key navigation, `aria-selected`. |
| `Modal` | modal.tsx | Native `<dialog>`: focus trap, Escape, backdrop click; unique title id per instance. |
| `ConfirmDialog`, `ConfirmProvider`, `useConfirm` | confirm-dialog.tsx | Replaces `window.confirm()` (CODE-010). `const ok = await confirm({ title, message, confirmLabel: "Delete", danger: true })`. Falls back to `window.confirm` if the provider is not mounted. |
| `ToastProvider`, `useToast` | toast.tsx | `toast("Saved", "success")`. Max 3 visible, 5s, dismissible; `role="status"` (errors `role="alert"`); sits above the bottom bar. |
| `Dropdown` / `.ui-menu` | dropdown.tsx | Menu button with keyboard support. |
| `Skeleton`, `PostSkeleton`, `ListSkeleton` | skeleton.tsx | Shimmer off under reduced motion. |
| `EmptyState` | empty-state.tsx | Icon, title, text, one primary action. |
| `ErrorState` | error-state.tsx | Same layout, danger icon, `role="alert"`, `onRetry`. |
| `ThemeToggle`, `useTheme` | theme.tsx | System / Light / Dark radiogroup. |
| `PublicHeader` | public-header.tsx | Server component: the shell header for static SEO pages (legal, things-to-do). |
| Composites | composer, feed-post, event-card, cover-header | Feed and event building blocks from Phase 1. |

Not built yet (spec 7.4) because nothing in the shell needs them: Radio group (use native radios in `FormField`), Tooltip
(use `title` + `aria-label` for now), Drawer (the shell drawer and `.fs-scrim` sheet exist as CSS only), Pagination
(lists use "load more"), image gallery. Build them in Phase 4 when the first page needs them, here, not in the page.

## Mounting

`ConfirmProvider` and `ToastProvider` are client providers. Mount them once around the app shell content in Phase 4
(the shell file is shared with other agents; adding providers there is a one-line change listed in the log).

## Rules

- Never use a raw `<button>` with only an icon: use `IconButton`.
- Never call `window.confirm` / `alert`: use `useConfirm` / `useToast`.
- One `<h1>` per page. Hidden SEO copies (`seo-summary.tsx`) use `<h2>`.
- Decorative links that duplicate a nearby text link (thumbnails) get `aria-hidden` and `tabIndex={-1}` (LIVE-005 pattern).
