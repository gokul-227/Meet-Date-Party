# Product analytics events

What we count to see which steps people reach, and the rules that keep it small and private. Code:
`src/lib/analytics/` (taxonomy, browser, server, Growth queries), `src/lib/discovery/handlers/analytics.ts` (API),
`src/components/analytics/visit-beacon.tsx`. Tests: `tests/analytics.test.ts`.

## Rules

- Names are `object_action`. Each event has an allow-list of properties (`EVENT_PROPERTIES` in `taxonomy.ts`).
  Values are booleans, small numbers or short lowercase tokens; keys with a vocabulary accept only listed values.
  Anything else is dropped before it is stored.
- Never recorded: names, email addresses, messages, profile text, photos, search words, which events or people
  someone looks at, anything about dating beyond "dating opened", any place more precise than a city, page addresses.
- State changes (sign-up, first RSVP, subscription …) are recorded by the server where they happen. The browser
  may only send interaction events; the API answers 422 to anything else.
- Do Not Track (`DNT: 1`) or Global Privacy Control (`Sec-GPC: 1`): the browser sends nothing and keeps no
  campaign labels; the server stores nothing from the browser and forwards nothing to PostHog for that request.
- Visits sent from the staff console host are ignored.
- Staff accounts are left out of every Growth figure.
- Account deletion sets `userId` to null, so a person's events remain only as anonymous counts. The data export
  (Settings › Account) includes the person's events.

## Events

| Event | Sent by | Properties | Notes |
| --- | --- | --- | --- |
| `landing_viewed` | browser, signed out allowed | `page`, `referrer` (kinds only) | once per browser tab |
| `signup_started` | browser, signed out allowed | `method` | code requested |
| `onboarding_started` | browser, signed in | `step` | once per tab |
| `feature_used` | browser, signed in | `feature` | once per screen per tab |
| `signup_completed` | server | `method`, `referred`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` | 18+ and terms confirmed |
| `email_verified` | server | `method` | once per person |
| `onboarding_completed` | server | none | once per person |
| `first_value_reached` | server | `value` (`rsvp`, `outing_created`, `outing_joined`) | once per person: activation |
| `search_performed` | server | `area`, `results`, `filters` | never the words or the city |
| `support_requested` | server | `channel` | contact form |
| `referral_attributed` | server | none | invite link used at sign-up |
| `integration_used` | server | `integration`, `action` | calendar feed |
| `returning_session` | server | `days_since_signup` | only with "return counts" on in Settings; once per UTC day, never on the sign-up day |
| `subscription_started` / `_converted` / `_cancelled` | server | `plan` | only while payments run in the sandbox; billing is off in production |

## Campaign labels

`utm_source`, `utm_medium`, `utm_campaign` and `utm_content` of the first link in a tab are kept in session storage
(`mdp.attribution`, never a cookie) and sent once, in the `X-MDP-Attribution` header of the request that completes
sign-up. `utm_term` is dropped. Invite codes keep their own flow (docs/GROWTH.md).

## Storage

Table `ProductEvent` (migration `20270101040000_product_events`, additive; reverse with `DROP TABLE "ProductEvent"`).
The migration also back-dates `first_value_reached` (first going/interested RSVP) and `onboarding_completed` (saved
profile) for people who reached those steps before events existed, so Growth does not undercount them.

## Growth view

Admin console → Analytics → Growth (`GET /api/analytics/growth`, staff with `platform.read`, console host only):
sign-ups per day and week, activation, a visits → sign-up → activated → returning funnel, retention by sign-up week
(members with return counts on only), features used, sign-up sources and campaigns, referrer kinds, searches with
no results, integrations, support requests and subscriptions. All days and weeks are UTC.

## PostHog EU (off by default)

Events are always stored in our own database. They are also forwarded to PostHog EU only when **both**
`POSTHOG_KEY` and `POSTHOG_PRODUCT_EVENTS=on` are set (`POSTHOG_KEY` alone only feeds the older conversion counter).
Forwarding is server-side, fire-and-forget with a short timeout (`POSTHOG_TIMEOUT_MS`, default 1500), GeoIP off, no
cookies, no session recording. The person id is an HMAC of the account id keyed with `ANALYTICS_ID_SALT`; without
the salt, or for events without a person, every event gets a random id and no person profile is made.
