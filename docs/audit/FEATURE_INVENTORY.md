# Feature inventory audit (Phase 0, spec 4.3)

Written 2026-12-06 from source, without running the app. Status meanings:
- **Verified**: the code path was traced from UI to API to DB model.
- **Partial**: some pieces exist but there are gaps, or it was only traced on one side.
- **Not found**: no implementation was located.

None of this was exercised at runtime, because the local DB was down (see `docs/implementation/BASELINE.md`). The earlier phase checklist is in `docs/FEATURE_INVENTORY.md`, and the dating feature list is in `modules/dating/FEATURE_MATRIX.md`.

Abbreviations: `API` = `src/app/api/[...path]/route.ts`, `H/` = `src/lib/discovery/handlers/`, `DAPP` = `modules/dating/src/server/app.ts`, `DUI` = `src/components/dating/dating-app.tsx`.

## Critical flows, traced end to end

| Feature | Frontend | API | DB | Status / notes |
|---|---|---|---|---|
| Registration | `components/account/auth.tsx`, `code-sign-in.tsx`, `onboarding/welcome.tsx` | `API` `auth/code/request` (:271), `auth/code/verify` (:313), which creates a pending user; `auth/oauth/complete` (:404) sets username and `ageConfirmedAt` | User, LoginCode, AuditLog | **Verified.** Password `auth/register` is a legacy branch (:350). |
| Auth / sign-in | same, plus `auth-gate/*` modal | code verify; WorkOS (`api/auth/workos/*`, `lib/workos.ts`); OAuth (`api/auth/oauth/[provider]/*`, `lib/oauth.ts`); `auth/logout` (:359) | Session (hashed token), OAuthAccount, LoginCode | **Verified.** The `fo_session` cookie is set in `lib/security.ts:77`. Dating reuses it through `modules/dating/src/server/unified.ts`. |
| Profile (social) | `pages/profile-page.tsx`, `discovery/soc-*` | `API` `profile/:username` GET (:168), `creator/profile` (:491); `H/social.ts` case `profile` | User, UserProfile, CreatorProfile | **Verified** |
| Profile (dating) | `DUI` | `DAPP` GET/PATCH `/profile/me`, `/profile/preferences`, `/profile/photos` (POST, DELETE, order) | dating `profiles`, `discovery_preferences`, `profile_photos` | **Verified** |
| Discovery (events/venues) | `discovery/ev-discover.tsx`, `events.tsx`, `venues.tsx`, `map.tsx`, `nightlife.tsx` | `H/events.ts`, `venues.ts`, `search.ts`, `geo.ts` | Event, Venue, City, Category (PostGIS `geog`) | **Verified** |
| Discovery (dating) | `DUI`, `swipe-deck.tsx` | `DAPP` GET `/discovery`, `/discovery/:id`, POST `/discovery/rewind`, GET `/options` | dating `profiles`, `passes`, `likes` | **Verified** |
| Likes | Social: `ui/feed-post.tsx`. Dating: swipe deck | Social: `API` `posts/:id` (:714) like actions. Dating: `DAPP` POST `/discovery/:id/(like\|pass)`, GET `/likes/` (premium `received_likes` entitlement) | Like (main); `likes`/`passes` (dating) | **Verified** |
| Matching | `DUI` matches view | `DAPP` GET `/matches`, `/matches/:id`, POST `/matches/:id/extend`, DELETE `/matches/:id`; a match is created on a mutual like | dating `matches` (`user_a<user_b`) | **Verified.** The main app has no matching. "Go together" (`H/outings.ts`, `go-together.tsx`) is a separate social pairing feature. |
| Events (create/RSVP/manage) | `ev-form.tsx`, `ev-detail.tsx`, `ev-manage.tsx`, `ev-tickets.tsx`, `ev-people.tsx` | `H/events.ts` (`rsvp` :935, approve/decline :956), ICS and QR (`lib/discovery/events-ics.ts`, `events-qr.ts`) | Event, EventRsvp, EventInvite, EventArtist, EventTombstone | **Verified.** Tickets are QR/RSVP-based, with no paid ticketing. |
| Messaging (social) | `pages/messages-page.tsx`, `discovery/soc-chat.tsx` | `API` GET/POST `conversations` (:221, :984, :1014); `H/social.ts` case `chats` | Conversation, ConversationParticipant, Message | **Verified.** Polling or unread counts only (`H/unread.ts`), with no realtime. |
| Messaging (dating) | `DUI` | `DAPP` `/conversations`, `/conversations/:id/messages`, websocket `/api/v1/ws` | dating `conversations`, `messages`, `message_receipts` | **Verified.** The websocket keeps state in memory and only works with a single instance. |
| Notifications | `pages/notifications-page.tsx`, shell badges | `API` GET `notifications` (:188), `notifications/read` (:1085); `H/unread.ts`; dating GET `/notifications`, PATCH `/notifications/:id/read` | Notification (main), `notifications` (dating) | **Partial.** There are two separate feeds, and no push or email notification channel was found apart from account mail. |
| Subscriptions/payments (creator) | `discovery/creator-extras.tsx`, `admin/billing.tsx` | `API` `subscriptions/checkout\|confirm\|cancel\|renew\|refund` (:826-972); `api/webhooks/payments`; `lib/payments.ts` | Subscription, PaymentTransaction, PaymentEvent, Payout, Tip, PostPurchase | **Partial.** The provider is sandbox-only and refuses to run unless `PAYMENT_MODE=sandbox` (`lib/payments.ts:42`). |
| Subscriptions/payments (dating) | `DUI` plans/upgrade | `DAPP` GET `/subscriptions`, POST `/subscriptions/checkout`, POST `/api/v1/webhooks/billing` (raw body plus Stripe signature) | dating `subscriptions`, `entitlements`, `billing_events` | **Verified** in code, with live Stripe (`modules/dating/src/server/billing.ts`). Production state was not checked. |
| Settings | `account/pages.tsx` | `API` POST `settings` (:447), GET `me` (:144, includes `ownData`) | UserSettings, User | **Verified** |
| Account deletion | Main: admin only (`admin/people.tsx:50`). Dating: `DUI` | Main: admin-v2 delete (`lib/admin/users.ts`, audited as `admin.user.delete`). Dating: `DAPP` `DELETE /account` | User cascade; dating `users` status `deleted` | **Partial.** Users of the main app cannot delete their own accounts, and accounts with payments or reports cannot be deleted at all. |
| Admin ops | `components/admin/*` (console, people, trust, content, listings, billing, sources, ops, insights) on the admin host | `API` `admin`, `admin/action` (:1118); `admin-v2` → `lib/admin/*`; `H/admin.ts`, `H/sources.ts`; dating `/admin/*` | AuditLog, Report, FeatureFlag, PlatformSetting, Incident, SupportTicket, ImportJob | **Verified.** Dating moderation is a separate admin surface with no UI linkage found. |

## Other features

| Feature | Where | Status |
|---|---|---|
| Social feed, posts, comments, bookmarks, follow | `discovery/social.tsx`, `soc-post.tsx`, `pages/bookmarks-page.tsx`; `API` `feed`, `posts`, `comments/:id`, `follow` (:789) | Verified |
| Stories | `discovery/soc-stories.tsx`; `H/social.ts` `stories`; Story, StoryView | Verified |
| Communities | `discovery/communities.tsx`; `H/communities.ts`; Community, CommunityMember; `scripts/seed-starter-communities.ts` | Verified |
| Go together / outings | `discovery/go-together.tsx`; `H/outings.ts`; Outing, OutingMember | Verified |
| Saved items, blocks | `H/social.ts` `saved`, `blocks`; SavedItem, UserBlock | Verified (main and dating blocks are not shared) |
| Reports / moderation | `API` `reports` (:1098), `reports-v2`; dating `/users/:id/report`, `/admin/reports/:id`; `lib/discovery/admin-moderation.ts` | Verified (two queues) |
| Creator onboarding/verification/earnings | `API` `creator/verification` (:559); `lib/discovery/creator-*.ts` | Partial (payouts depend on sandbox payments) |
| Dating photo verification | `DAPP` `/verification`, `/verification/photo`, `/admin/verifications/:id` | Verified in code; check the actual verification method |
| Search | `H/search.ts`, `lib/city-suggest.ts` | Verified |
| Uploads/media | `API` `uploads` (:581), `lib/storage.ts`, `api/media/[id]`, `covers/[...key]` | Verified |
| Event ingestion | `lib/aggregation/*`, `scripts/import-sources.ts`, `worker.ts`, `job-worker.ts`, `api/jobs/*`; DataSource, ImportJob, SourceRecord, DuplicateCandidate | Verified |
| SEO (things-to-do, sitemaps, IndexNow, og) | `src/app/things-to-do/*`, `sitemap*`, `lib/seo.ts`, `lib/indexnow.ts` | Verified |
| Slack ops / commands | `lib/slack*.ts`, `api/slack/*`; SlackIdentity, SlackLinkCode | Verified |
| Feature flags / platform settings / banner | `lib/admin/platform.ts`, `api/banner`; FeatureFlag, PlatformSetting | Verified |
| Age verification / adult content gating | `lib/discovery/adult-content.ts`; AgeVerification; `viewer()` requires `ageConfirmedAt` | Partial (self-attested 18+; the AgeVerification flow was not traced) |
| Data export (GDPR) | `ownData` returned by GET `me` | Partial (no dedicated download, and no dating export found) |
| Unified dating enrolment | `DAPP` `/unified/me`, `/unified/enroll`; `unified.ts` | Verified (needs `UNIFIED_DATABASE_URL`) |
| Push notifications / email digests to users | none | Not found |
| Video/voice calls | none | Not found |
