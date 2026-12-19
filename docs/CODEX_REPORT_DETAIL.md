# Meet Date Party detail pages

Status refers to implementation. No page was opened in a browser. Visual acceptance and interaction testing are pending.

| Area | Status | Changes |
| --- | --- | --- |
| Creator and member profile | Done | Overlapping round avatar, compact fallback when there is no cover, facts and wrapping actions. Intro and posts sit side by side. On small screens creator tools follow the feed. Posts and Photos keep their routes. About now includes Browse events because the old Events tab always displayed an empty state. Updated directory chips, creator list states and the sandbox confirmation using the shared modal. |
| Event | Done | Cover, local date block, venue, host, RSVP and sharing above Details and Discussion. The side column shows the host, location, existing map links and permitted attendees. Related events have loading, empty and failure messages. Discussion uses the existing Go Together flow. People marked Going can open Event chat there. There is no inline discussion feed or new chat request. |
| Venue | Done | Separated the cover from the name, badges, save and directions controls. Kept Overview, Upcoming, Reviews and Nearby. About and upcoming items sit beside the map, stats and claim controls. Venue search and submission are unchanged. |
| Community | Done | Cover, privacy, member count, membership state, actions and wrapping tabs. About appears beside the selected content on desktop. Owner deletion stays in the full About view. Existing member filters, event list and chat permissions remain in use. |
| Outing | Done | Uses the existing outing cover helper and credits. The header groups time, place, status and actions. About shows the host and linked event when provided. The roster and host tools sit beside group chat. |

The new stylesheet is `src/app/detail-pages.css`. It uses existing theme tokens and switches columns based on available content width at 760px. No shell, sign-in, global theme, server, schema, SEO, billing or test files changed. No schema changes are needed. Profile feed and directory fetch errors still depend on the parent application. No build, server, browser, deployment or database setup was run.

## Checks

Ran the requested commands after each area, with the profile and community implementations checked together in two passes and event and venue in two passes. Repeated checks after outing and final adjustments.

| Command | Result |
| --- | --- |
| `npm run -s typecheck` | Passed |
| `npm run -s lint` | Initially flagged the community URL tab sync after formatting moved its existing directive. Restored the directive to the affected line. Final result was 0 errors and 26 warnings. |
| `npx vitest run` | Stopped before running tests. The sandbox denied a temporary config write under the linked node_modules/.vite-temp directory. |
| `npx vitest run --configLoader runner --no-cache` | 49 files passed and 3 failed. 617 tests passed, 15 failed and 6 were skipped by the suite. Prisma reported missing DATABASE_URL in account-deletion.test.ts, login-code.test.ts and social-db.test.ts. No tests were changed or filtered. |
| `git diff --check` | Passed |
| `node_modules/.bin/eslint src/components/discovery/ev-detail.tsx` | Passed |
| `node_modules/.bin/eslint $(git diff --name-only -- src/components)` | 0 errors and 1 warning for the existing redirect after community deletion. |

Formatting used `node_modules/.bin/prettier --write src/components/discovery/community/community-page.tsx` and `node_modules/.bin/prettier --write src/app/detail-pages.css`.

## Browser review

Use light and dark themes at 1440×900, 1280, 768, 390 and 360px. Check with the shell rail visible and collapsed. Look for clipped cover credits, stretched photos, text over images, blank columns, long words widening the page, and controls obscured by the fixed bars. Scroll to the last action. Check keyboard focus, contrast and phone tap targets. Simulate slow and failed requests and empty lists.

1. Open a creator as a visitor and as the owner. Try missing cover and avatar, a long name and a long tier name. Follow, message and switch Posts, About and Photos. Check the directory filters and the owner earnings table. Open sandbox confirmation and check focus containment, Escape, focus return and phone sheet layout.
2. Open upcoming, past, canceled and restricted events. Check the event timezone, Going, Interested, waitlist, privacy controls, QR ticket, calendar download and organizer tools. On phones tap the sticky RSVP link and verify the target clears the header. Check Discussion through to Event chat with and without a Going RSVP.
3. Open a venue and a nightlife listing. Check long addresses and hours, map interaction, save, directions, sharing, reviews, nearby results and owner or admin controls.
4. Open public and private communities as guest, pending member, active member and owner. Check direct tab URLs, join and leave, posting, moderation, pending counts and member-only chat. Confirm the summary moves below content on phones.
5. Check open, full and canceled outings. Try the request form, invitations, pending decisions and host controls. Verify chat access for accepted members and the restricted message for others.
