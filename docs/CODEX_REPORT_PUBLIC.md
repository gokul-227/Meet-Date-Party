# Signed-out redesign

Status describes the implementation. I could not verify the rendered pages in a browser.

| Page or component | Status | Changes |
| --- | --- | --- |
| / | done | Explore rail, weekly events, city links, passwordless sign-in and theme control. On phones the sign-in form and public browsing link come first. |
| /login | partly | Branded header, smaller benefit cards and revised standalone form layout. The existing standalone shell has no tab navigation. |
| /register | partly | Same responsive layout as login. Kept its own title, form, account switch and help links. Same navigation limitation. |
| Sign-up gate | done | Branded dialog and phone sheet, visible focus, explicit close before focus restoration, existing provider links and code flow. |
| /about | done | Article with section links and shared help navigation. |
| /contact | done | Section links, responsive form, existing submission and error handling. |
| /impressum | done | Article and section navigation. |
| /privacy | done | Article and section navigation. |
| /safety | done | Article and section navigation. |
| /terms | done | Article and section navigation. |
| 404 | done | Home action and links to public destinations. |
| Route error | done | Retry action, home link, recovery links and existing error reporting. |
| Root error | done | Standalone branded fallback with retry, home and contact links. Independent of the main layout. |
| /things-to-do | done | City cards and directory, public browsing rail, separate empty and failed-load messages. |
| /things-to-do/[city] | done | Compact city photo or existing illustration, credit, date and topic navigation, events by day. |
| /things-to-do/[city]/[topic] | done | Shared guide layout with active filter and archive link. |
| /things-to-do/[city]/[topic]/[when] | done | Shared guide layout with time-specific results. |
| /things-to-do/[city]/all/[[...page]] | done | Date groups, time labels, pagination and weekly guide link. |
| /things-to-do/[city]/[topic]/all/[[...page]] | done | Same archive layout with topic navigation. |
| Home SEO summary | done | Reveals the existing hidden summary when keyboard focus enters its links. |
| Other SEO summaries | not touched | Kept the content and structured data for discovery pages outside the redesign. |

## Scope and implementation

- PublicBar provides the desktop header and fixed phone navigation. The account icon opens registration. All new styling lives in src/app/public-pages.css and uses existing theme tokens. Replaced the dedicated legal, guide and gate stylesheets. The old landing selectors in shared social, account and onboarding stylesheets are unused and remain outside the edit scope.
- The standalone forms are actually in src/components/account/auth.tsx and wrapped in experience.tsx. Neither file was edited. The gate provider imports the stylesheet through the existing shell. Standalone styles target only the passwordless form via :has(). Verify this import path again if the shell changes.
- Updated the landing-only server component in src/components/onboarding/landing-live.tsx. The event and city queries, city selection and deduplication are unchanged. A failed query formerly removed the section silently. Now it shows an explanation and a browsing link. Suspense covers pending results.
- Guide links show pending navigation via useLinkStatus. Direct requests wait for the server so redirects and 404s retain HTTP status. There is no separate initial guide skeleton. Unexpected route failures use the app boundary. The guide join prompt stays in the document flow to avoid covering phone tabs.
- Fixed an empty Today heading and used the installed Next.js retry callback for error recovery. Both error boundaries retain error capture.
- No changes to tests, auth endpoints, rate limits, redirects, consent text, billing, schema or dependencies. No schema work needed. No server, database, deployment or Git write operations.

## Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed after integration. Early checks in parallel found the new shared header before it was created. |
| `npm run lint` | 0 errors, 25 warnings. An intermediate internal-link error was fixed. |
| `npx vitest run` | 615 passed, 15 failed, 6 skipped across 51 files. The database failures report missing DATABASE_URL. No tests were changed or excluded. |
| `git diff --check` | Passed. |
| `node_modules/.bin/prettier --write src/app/public-pages.css src/components/{landing,public-bar,onboarding/landing-live,auth-gate/modal}.tsx` | Completed. |

Typecheck, lint and Vitest were repeated during the legal, recovery, guides, landing and gate passes. A local Python comparison with git show HEAD confirmed all six legal pages are identical after removing the new import and restoring the article wrapper. A static token check found no unresolved variables.

## Remaining verification

Playwright's bundled Chromium was missing. Launching the installed Chrome through Playwright ended with SIGABRT. No browser screenshots, measured overflow or accessibility results are available. Review light and dark themes at 1440, 1280, 768, 390 and 360 pixels, especially tab clearance, keyboard order, dialog focus return and long titles. Check login, registration, code resend, provider return, contact submission and event data states in a configured local environment. No live services were used.

## Production build

- `npm run build` stalled during Turbopack compilation. I interrupted it after several minutes with no output in the server or static directories. The default build remains unverified.
- `npm run build -- --webpack` initially encountered the running build lock. After the first process exited, the same command passed, including TypeScript and 14 of 14 static pages. Node reported a module.register deprecation warning. I restored the generated next-env.d.ts import paths to their original state.
- Inspected the generated HTML under .next/server/app for all six legal routes and the 404 with Python. Each had one h1, the public header, no duplicate IDs and no unresolved in-page fragment links.
- Follow up on the default Turbopack build in the normal development environment. The Webpack flag was used only for verification. Project build settings are unchanged.
