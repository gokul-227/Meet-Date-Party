# Conversion Fixes & Pricing Page Report

## Summary of Changes

1. **RSVP / Interested / Save intent persistence across sign-up & onboarding**
   - Added URL-safe intent helpers (`intentParamFor`, `withIntentParam`, `readIntentParam`, `stripIntentParam`, `toastForReplay`) in `src/lib/auth-gate/intent.ts`.
   - Updated `AuthGateProvider` (`src/components/auth-gate/provider.tsx`) to:
     - Continue saving the pending action in `sessionStorage`, AND carry `?intent=going|interested|save` inside `next` for the sign-up modal and fallback `/login?next=...` redirect so intent survives OAuth / cross-tab / `/complete-profile` / `/welcome?next=...` redirects.
     - Strip `?intent=` via `history.replaceState` before replaying/reloading so the action is applied once.
     - Show plain, friendly replay toasts: `"You're going"`, `"You're interested"`, `"You're on the waitlist"`, `"Request sent"`, `"Saved"`, or `"Removed from saved"`.
     - Expose `useGateToast()` from `@/components/auth-gate`.
   - Added a URL `?intent=going|interested|save` fallback in `EventDetail` (`src/components/discovery/ev-detail.tsx`) for cases where `sessionStorage` did not survive the redirect; guarded against double-apply when `AuthGateProvider` already holds a matching `sessionStorage` intent.
   - Updated `SaveButton` (`src/components/discovery/soc-ui.tsx`) to listen to `useGateReplayed` for `saved/toggle` and flip to `"Saved ✓"`.

2. **Sticky bottom "RSVP" button on event pages**
   - Updated `.ev-stickybar` in `src/components/discovery/ev-detail.tsx`:
     - External ticket links keep `"Get tickets"`.
     - Signed-out visitors get `<GateButton action="rsvp" ... payload={rsvpPayload("GOING")}>` (opens the sign-up dialog with the Going intent).
     - Signed-in visitors (when `canRsvp`) get a button calling `rsvp("GOING")` directly, matching the main hero button states (`You're going`, `On the waitlist`, `Request sent`, `Request to join`, `Join waitlist`, `Sold out`, `RSVP`).
     - Signed-in visitors when `!canRsvp` fall back to `#tickets`.

3. **Merged `/complete-profile` consent checkbox**
   - Merged the two checkboxes (`ageConfirmed` and `termsAccepted`) in `AccountForm` (`src/components/account/auth.tsx`) into a single required checkbox: `"I am 18 or older and accept the Terms and Privacy Policy"` (keeping both `<Link href="/terms">` and `<Link href="/privacy">`).
   - On submit, sends both `ageConfirmed: true` and `termsAccepted: true` (and removes the temporary `consent` key).
   - Verified `src/app/api/[...path]/route.ts` (`auth/oauth/complete`) still enforces `ageConfirmed: z.literal(true)` and `termsAccepted: z.literal(true)`. Age gate was not weakened.

4. **Non-blocking join card + phone dismissible bottom banner**
   - Added `JoinCard` (`src/components/auth-gate/join-card.tsx`, exported from `src/components/auth-gate/index.ts`): Facebook-style white card (`--surface`, 8px radius, `--shadow-card`, no border, `#EBF5FF` icon badge, `#0866FF` primary button, no user counts or fake activity). Copy: `"Join Meet-Date-Party — it's free"` / `"See who's going, get reminders and meet people going to the same events."`
   - Placed `<JoinCard />` on:
     - Event detail (`src/components/discovery/ev-detail.tsx`) directly beneath `"Who's going"` in the aside.
     - City pages (`src/components/discovery/discover.tsx` `CityView`).
     - Things-to-do pages (`src/app/things-to-do/page.tsx`, `src/app/things-to-do/landing.tsx`, `src/app/things-to-do/archive.tsx`).
     - Venue pages (`src/components/discovery/venues.tsx` `VenueDetail`).
     - Organizer pages (`src/components/discovery/ev-people.tsx` `OrganizerPage`).
   - Polished `.gate-bar` on phones in `src/app/public-pages.css`:
     - Ensures `.ttd-main .gate-bar` sits fixed at the bottom (`bottom: var(--mdp-bottom-bar-h, 0px)`) on viewports `<= 900px` with bottom padding on `body:has(.gate-bar) .ttd-shell` so content is not hidden behind it.
     - Enlarged `.gate-x` dismiss button to `44x44px` on phones.
     - Preserved the existing event-page rule hiding `.gate-bar` when `.ev-stickybar` is present on small phones (`<= 720px`) so bars do not stack/overlap.

5. **"Who's going" empty case copy**
   - Added optional `emptyText` prop (default `"No one yet. Be the first."`) to `SignupTeaser` (`src/components/auth-gate/teaser.tsx`).
   - Passed `emptyText="Be the first to say you're going"` from `src/components/discovery/ev-detail.tsx`.
   - Updated the signed-in empty state in `src/components/discovery/ev-detail.tsx` to read `"Be the first to say you're going."` when `counts.going + counts.interested === 0` (keeping the privacy opt-in explanation when people responded privately).

6. **Single typed plan catalogue + `/pricing` page (all free during launch)**
   - Created `src/lib/plans.ts` as the single source of truth:
     - Plans: `Free` (€0), `Plus` (€2.99/mo, €29.90/yr), `Pro` (€5.99/mo, €59.90/yr, `recommended: true`), `Max` (€9.99/mo, €99.90/yr), `Ultra` (€14.99/mo, €149.90/yr), `Business` (`Contact us` via `mailto:contact@meet-date-party.com`).
     - EUR only. Yearly = 2 months free (`10 * monthlyCents`).
     - Every paid plan has `launchFree: true`.
     - Per-plan limits: `dailyLikes`, `superLikesPerDay`, `seeWhoLikedYou`, `rewind`, `boostsPerMonth`, `advancedFilters`, `incognito`, `eventReminders`, `communitiesCanCreate`, `organizerTools`.
     - `isPlanLimitsEnforced()` defaults to `false` (`PLAN_LIMITS_ENFORCED === "true"`).
     - `planLimit(user, key, options)` returns full access (`null` / `true`) while `PLAN_LIMITS_ENFORCED` is false.
   - Created `/pricing` (`src/app/pricing/page.tsx`, `src/components/pricing/pricing-view.tsx`, `src/components/pricing/pricing.css`):
     - Monthly / Yearly (`2 months free`) toggle.
     - All 6 plans in a responsive grid (1 col phone, 2 col tablet, 3 col desktop) using design tokens only (light & dark themes).
     - `"Recommended"` badge on Pro and `"Free during launch"` on every paid plan; Business CTA is `mailto:contact@meet-date-party.com`.
     - Scroll-contained comparison table (`overflow-x: auto` inside `.prc-table-wrap` so the page never scrolls sideways).
     - Honest FAQ including `"Paid plans are free while we launch. We'll tell you before any charge."`
     - JSON-LD `Product` with `Offer` entries using `priceCurrency: "EUR"`, plus `FAQPage` and breadcrumbs.
     - SEO title, description, canonical, Open Graph, and Twitter metadata.
     - Added `/pricing` to `STATIC_PAGES` in `src/lib/sitemap.ts`.
   - Linked `/pricing` from:
     - Footers: `src/components/landing.tsx`, `src/components/social-shell.tsx`, `src/app/things-to-do/layout.tsx`, `src/app/(legal)/layout.tsx`, `src/components/experience.tsx`.
     - Account menu: `src/components/social-shell.tsx` (`"Plans & pricing"`).
     - Dating upgrade screen: `Plans()` in `src/components/dating/dating-app.tsx` now renders from `PLANS` with `"Free during launch"`, EUR reference prices, `"Recommended"` on Pro, Business `mailto:` link, and `/pricing` links. Backend checkout/billing/subscription code paths and env flags were NOT altered or enabled.
   - Updated admin billing view (`AdminPlans` in `src/components/admin/billing.tsx`) to display the read-only launch plan catalogue (EUR monthly/yearly, launch status, `PLAN_LIMITS_ENFORCED` state, and all per-plan limits).

7. **`/impressum` & public contact-detail audit**
   - Checked `src/app/(legal)/impressum/page.tsx`, `about`, `contact`, `privacy`, `safety`, `terms`, `src/lib/legal.ts`, `src/lib/seo.ts`, and `src/lib/mail.ts`.
   - Body text of all legal pages already used only `contact@meet-date-party.com` with no personal name, postal address, or phone number.
   - Removed stale metadata wording from `src/app/(legal)/impressum/page.tsx`: replaced `"the operator, contact address and responsible person under German law."` with `"contact information and responsibility for content."` in both `metadata.description` and `openGraph.description`.
   - Noted non-public / listing-data occurrences intentionally left untouched:
     - `src/lib/official.ts`: `OFFICIAL_EMAIL = "official@meet-date-party.com"` (internal seeded starter-community system account, not displayed on public pages).
     - `src/lib/slack-ops.ts:237`: internal GitHub commit link used by Slack ops.
     - `src/components/discovery/venues.tsx`: venue listing phone/address fields imported from OpenStreetMap (not owner contact details).
     - `src/components/account/code-sign-in.tsx`: placeholder `"you@example.com"`.

## Files Changed / Added

### Modified
- `src/app/(legal)/impressum/page.tsx`
- `src/app/(legal)/layout.tsx`
- `src/app/public-pages.css`
- `src/app/things-to-do/archive.tsx`
- `src/app/things-to-do/landing.tsx`
- `src/app/things-to-do/layout.tsx`
- `src/app/things-to-do/page.tsx`
- `src/components/account/auth.tsx`
- `src/components/admin/billing.tsx`
- `src/components/auth-gate/index.ts`
- `src/components/auth-gate/provider.tsx`
- `src/components/auth-gate/teaser.tsx`
- `src/components/dating/dating-app.tsx`
- `src/components/discovery/discover.tsx`
- `src/components/discovery/ev-detail.tsx`
- `src/components/discovery/ev-people.tsx`
- `src/components/discovery/soc-ui.tsx`
- `src/components/discovery/venues.tsx`
- `src/components/experience.tsx`
- `src/components/landing.tsx`
- `src/components/social-shell.tsx`
- `src/lib/auth-gate/intent.ts`
- `src/lib/sitemap.ts`
- `tests/auth-gate.test.ts`

### Added
- `src/lib/plans.ts`
- `src/components/auth-gate/join-card.tsx`
- `src/components/pricing/pricing-view.tsx`
- `src/components/pricing/pricing.css`
- `src/app/pricing/page.tsx`
- `tests/plans.test.ts`
- `tests/conversion-ui.test.ts`
- `docs/AGENT_REPORT_CONVERSION.md`

## Verification Results

- `npm run typecheck`: **PASS** (`0` errors)
- `npm run lint`: **PASS** (`0` errors, `26` pre-existing warnings; no new warnings in modified/added files)
- `npm test` (`vitest run`):
  - **51 passed test files, 630 passed unit tests** (including all new tests in `tests/auth-gate.test.ts`, `tests/plans.test.ts`, and `tests/conversion-ui.test.ts`).
  - **3 failed/skipped DB-dependent suites** due to `DATABASE_URL` not being set in this environment (`.env` and live DBs must not be read/touched):
    - `tests/account-deletion.test.ts` (9 failed — missing `DATABASE_URL`)
    - `tests/login-code.test.ts` (6 failed — missing `DATABASE_URL`)
    - `tests/social-db.test.ts` (6 skipped — missing `DATABASE_URL`)

## Items Not Done & Why

- **Playwright e2e test for RSVP intent flow**: `playwright.config.ts` requires a running server at `http://127.0.0.1:3100` connected to a database and `.local/mail` dev mailbox. Because this environment forbids touching `.env` or live databases and has no `DATABASE_URL` configured, e2e tests could not be run and no unverified e2e spec was added.
- **Database schema changes needed (out of scope)**: None are required for launch while all paid plans are free and `PLAN_LIMITS_ENFORCED` defaults to `false`. When enforcing plans later, add a `plan` column/enum (`FREE | PLUS | PRO | MAX | ULTRA | BUSINESS`) and optional `planExpiresAt` on the user/subscription model, plus daily like/super-like/boost usage counters.
- **Visual/browser screenshot checks at 1440/1280/768/390/360px**: Not run in this environment because no running app server/DB is available. Review `/pricing`, `/events/<slug>`, `/cities/<slug>`, `/things-to-do/<city>`, `/venues/<slug>`, `/organizers/<slug>`, and `/complete-profile` in both light and dark modes before deploying.
- **Commit / push / deploy**: Intentionally not performed per working rules.
