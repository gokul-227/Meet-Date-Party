# Meet Date Party v4

Use the semantic properties in `src/app/tokens.css`. The app and input share #F0F2F5 in light mode. Use `--bg-surface` for panels, `--bg-hover` and `--bg-pressed` for interaction, and `--text-primary` and `--text-secondary` for copy. The existing canvas and surface tokens drive these aliases so the account theme switch and system preference stay synchronized.

Raspberry 600 (#D6246E) fills primary actions. Raspberry 700 (#BA1C5E) handles hover and light-theme text. Use `--brand-tint` with `--brand-soft-text` for selections. Use status colors for indicators and existing contrast-adjusted text tokens for labels. Pair color with a label or icon.

## Shared components

Reuse Button, FormField, inputs, Avatar, Card, FeedPost, Tabs, Modal, ConfirmDialog, Dropdown, Skeleton, Toast and empty/error states from `src/components/ui`. Use Lucide icons with accessible names on icon-only controls. Keep the 56px social bar, 8px card radius and 12px dialog radius. Use 44px minimum touch targets. Administrative tables and reason capture live in `src/components/admin/kit.tsx`.
