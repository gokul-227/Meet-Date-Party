# Pairly design system

Pairly is an original identity: “Meet people. Find your connection.” It uses warm rose/coral accents, cream/off-white backgrounds, charcoal text and muted neutral surfaces. It does not copy Tinder logos, branded assets or proprietary illustration.

The frontend defines shared components for branding, page headings, errors, empty states, profile cards, dialogs, forms, pagination and navigation. See `src/client/main.tsx` and `src/client/styles.css` for implemented values.

## Principles

- Large readable headings with short supporting copy; restrained accent color.
- Rounded profile photography surfaces, compact interest chips and clear action labels.
- Persistent desktop navigation, condensed mobile navigation, keyboard focus visibility.
- Visible validation, loading, empty, disabled and success states.
- Safe product defaults: private precise location; clear report/block controls; explicit account deletion confirmation.

Profile cards contain a gallery, name/age, verification presentation when earned, city/optional approximate distance, biography and interests. Pass, enhanced interest and like use distinct symbols and accessible names. A mutual match opens a connection modal. Chat uses distinct own/peer bubbles, timestamps and receipt text.

Synthetic development art is visibly representative, not a claim of real users. Verification badges are not granted by frontend logic. Real photo moderation and identity verification integrations remain separate release work.

Before release, test contrast, screen-reader announcements, focus trapping/restoration in every dialog, reduced motion, keyboard-only operation, touch targets and narrow-screen overflow. Browser screenshots are supporting evidence, not a substitute for accessibility auditing.
