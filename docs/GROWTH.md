# Ideas, invites and share cards

How the free tools that bring new visitors work, and the rules they follow. No ads, no rewards, no tracking pixels, no third-party services and no AI calls.

## Date and outing ideas (`/ideas`, `/ideas/:city`)

- Public, no account needed. Built by fixed rules from the city's published events in the next 14 days and its venues, plus evergreen ideas. Code: `src/lib/ideas.ts` (rules), `src/lib/ideas-server.ts` (data), `src/app/ideas`, `src/components/ideas`.
- Filters (cheap, rainy day, first date, group outing, after work, and when) run in the browser. Nothing a visitor picks is sent or stored.
- A city page is indexed and listed in the sitemap only with at least 5 upcoming events and 6 ideas with a real listing (`MIN_IDEA_EVENTS`, `MIN_IDEAS`). Other cities are `noindex`.
- Adult, private, corporate and family listings are left out (`EXCLUDED_CATEGORIES`).
- "Plan this with friends" opens the outing form with the title and place filled in, after sign-up if needed.

## Invites and sharing

- `/invite` (members): personal link, sharing buttons, the list of people who joined. `/join?ref=CODE` (public, `noindex`): first name of the inviter and the sign-up form.
- Tables `InviteCode` (one code per member) and `Referral` (one row per new member, written at the end of sign-up). Migration `20261220090000_invites` only adds tables.
- The code travels in the page address and page memory. No cookie and no browser storage, so it is lost when someone opens the site again without the link. (Campaign `utm_*` labels are separate: they are kept in session storage until sign-up, see docs/analytics/EVENTS.md.)
- The new member sees who invited them and can untick "Tell X that I joined". Then nothing is recorded.
- Self-invites, existing accounts, unknown codes and suspended inviters are ignored and never block a sign-up. The list hides blocked and suspended people.
- A member can make a new link at any time; the old one stops working.
- Deleting an account deletes its code and referral rows. The data export contains them.
- Share buttons (device share sheet, copy link, WhatsApp, email) are plain links on events, communities and outings: `src/components/share`.

| Endpoint | Who | Limit |
| --- | --- | --- |
| `GET /api/invites` | member | none of its own |
| `POST /api/invites/link` | member | 60 an hour |
| `POST /api/invites/reset` | member | 5 an hour |
| `GET /api/invites/by/:code` | anyone; first name only | 30 a minute per hashed IP |

## Shared outings

`/outings/:id` shows a public outing to visitors without an account: title, time, city, how many are going. Names and photos of the host and members are for signed-in members only, in the page and in the API. The page is `noindex`.

## Share cards (`/og/...`)

Own design, drawn by `src/app/og/[...path]/route.tsx` from `src/lib/og-cards.ts`, for events, communities, cities, outings, ideas and invites. Cards use public facts only. Private, draft and adult listings get the general card. Counts below the minimum sample are not printed.

## Usernames

A profile lives at `/<username>`. `src/lib/usernames.ts` lists the page names nobody can take; add new top-level routes there (`tests/usernames.test.ts` checks the route folders).

## Tests

`ideas`, `ideas-db`, `share`, `invites`, `invites-db`, `og-cards-db`, `usernames` and `public-audit-db` under `tests/`, and `tests/e2e/invites.spec.ts` in a browser.

## Release

Run `prisma migrate deploy` before or with the new version (`npm start` does this at boot). The privacy policy text about invites needs the owner's review.
