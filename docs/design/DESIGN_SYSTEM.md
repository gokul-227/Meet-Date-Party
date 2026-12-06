# Meet-Date-Party design system

Personality: modern, social, friendly, trustworthy, energetic. The look is an evolution of the current product: a
familiar social-app shell (top bar with icon tabs, left menu, right rail, bottom tab bar on phones), white cards on a
grey canvas, and a single rose brand colour used sparingly for primary actions, active states and the wordmark.
We borrow layout patterns only; never another network's name, logo, blue or icons. Icons come from `lucide-react`.

| Document | Contents |
| --- | --- |
| [DESIGN_TOKENS.md](DESIGN_TOKENS.md) | Every token, light and dark values, contrast ratios, legacy aliases |
| [COMPONENT_GUIDELINES.md](COMPONENT_GUIDELINES.md) | Shared primitives in `src/components/ui/`, their props and states |
| [RESPONSIVE_GUIDELINES.md](RESPONSIVE_GUIDELINES.md) | Breakpoints, shell behaviour, touch targets, overflow rules, test widths |
| [INTERACTION_PATTERNS.md](INTERACTION_PATTERNS.md) | Confirmation, validation, feedback, loading, empty and error rules |
| [INFORMATION_ARCHITECTURE.md](INFORMATION_ARCHITECTURE.md) | Navigation map and the 15 user journeys |
| [REDESIGN.md](REDESIGN.md) | Phase 1 shell notes (still accurate for layout classes) |

Principles
1. **Tokens only.** Colour, spacing, radius, shadow, type and motion come from `src/app/tokens.css`. Both themes then work automatically.
2. **One way to do a thing.** Use the primitive (Button, Input, Modal, Toast...) rather than page-specific CSS.
3. **Accessible by default.** AA contrast, visible focus (`:focus-visible` ring in `--focus-ring`), 44px touch targets, labelled controls, one `<h1>` per page, page-specific `<title>`.
4. **Calm surfaces.** Flat cards with level-1 shadow, 8px radius; gradients only for event artwork fallbacks; no glass effects; motion under 320ms and off with reduced motion.
5. **Mobile first.** Test at 320, 390, 768 and 1440; no horizontal overflow (`tests/phase3-screens.mjs`).

Theme: light and dark on every page, default follows the system, saved choice in `localStorage.mdp_theme` applied before first paint (`components/ui/theme-script.ts`).
