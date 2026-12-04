# Pairly API

Base URL: `/api/v1`. See [OpenAPI](DOCS/openapi.json) for the machine-readable route inventory. JSON request/response bodies are used unless an endpoint uploads multipart images or returns image bytes. Authentication is the HttpOnly `sid` session cookie. Production mutations require the configured exact `Origin`; browser WebSockets always require it. A request's user ID never replaces session authorization.

Errors return `{ "error": "message" }`; invalid input may include `details` with field/message. Typical status codes: 400 invalid request, 401 no valid session, 403 forbidden/entitlement, 404 unavailable resource, 409 duplicate/conflict, 429 rate limit, 503 unconfigured dependency. List endpoints use `limit` (1–50, default 20) and `offset` (0–100000, default 0), returning `{ "items": [...] }`.

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Authentication | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/resend-verification` |
| Profile | `GET/PATCH /profile/me`; `PATCH /profile/preferences`; `POST /profile/photos`; `DELETE /profile/photos/{id}`; `PATCH /profile/photos/order`; authenticated `GET /media/{id}` |
| Discovery | `GET /discovery`; `GET /discovery/{id}`; `POST /discovery/{id}/like`, `/pass`, `/interest` |
| Likes | `GET /likes/received`, `/likes/sent` |
| Matches | `GET /matches`, `/matches/{id}`; `DELETE /matches/{id}` |
| Conversations | `GET/POST /conversations`; `GET/POST /conversations/{id}/messages`; `POST /conversations/{id}/read`, `/delivered` |
| Safety | `POST /users/{id}/block`, `/users/{id}/report`; `DELETE /users/{id}/block`; `GET /blocks` |
| Notifications | `GET /notifications`; `PATCH /notifications/{id}/read` |
| Account | `DELETE /account` |
| Membership | `GET /subscriptions`; `POST /subscriptions/checkout`; `POST /webhooks/billing` |
| Administration | `GET /admin/overview?search=`; `POST /admin/users/{id}/status`; `PATCH /admin/reports/{id}`; `PATCH /admin/photos/{id}` |
| Realtime | Cookie-authenticated `GET /ws` WebSocket upgrade |

## Main payloads

Registration accepts `email`, `password` (12–128 characters) and ISO `dob`; only adults 18–100 are accepted. Login accepts email/password. Forgot password accepts email and returns an enumeration-safe message. Verification accepts a 64-character one-time `token`. Reset also accepts a new password. Tokens expire after 30 minutes and successful reset revokes sessions.

Profile patch accepts only defined fields: name, bio, gender, city, latitude/longitude, location consent, interests, attributes, visibility/distance flags, onboarding progress/completion and notification preferences. Completion requires verified email, name, bio, consented location, interests and an approved photo. Coordinates are never returned in another member's public profile.

Preferences require `min_age`, `max_age`, `distance_km` and nonempty `genders` (`woman`, `man`, `nonbinary`). Photo upload uses multipart file content restricted to JPEG/PNG/WebP, at most 8 MB; images are decoded/re-encoded to WebP. Ordering accepts `{ "ids": ["uuid", ...] }` containing each owned photo once.

Likes return `{ "matched": false }` or `{ "matched": true, "matchId": "uuid", "conversationId": "uuid" }`. Enhanced interest requires an active Plus/Premium entitlement. Received-like identities require Premium; a gated response contains a count without profiles. The backend determines match creation.

Send message: `{ "body": "Hello", "clientId": "uuid" }`. Bodies are trimmed and limited to 2000 characters. The client ID supports retry deduplication. Only members of an active, unblocked match can read/send/acknowledge messages. Read and delivered endpoints acknowledge eligible peer messages in a conversation.

Reports accept a 5–1500 character `reason`. Account deletion requires `{ "password": "...", "confirmation": "DELETE" }`. Administrator status action accepts `status` (`active` or `suspended`) and a reason of at least five characters; report resolution accepts `reviewed` or `dismissed`.

Checkout accepts `{ "plan": "plus" | "premium" }` and returns a provider URL. Only configured Stripe sandbox keys/prices are accepted. The return page never grants access. Billing webhook uses the original raw body and Stripe signature; duplicate event IDs are ignored. Provider subscription state is fetched before local entitlements update.

## Realtime contract

Connect to `ws://127.0.0.1:5179/api/v1/ws` locally via the Vite proxy; use `wss` when deployed. The existing same-origin cookie authenticates the handshake. The client sends `{ "type": "typing", "conversationId": "uuid" }`; the server rechecks session/match membership and limits typing frequency.

Server event types: `connected`, `refresh`, `message` with conversation ID, `receipt` with conversation ID, `typing` with conversation ID, or `error`. Message bodies travel through persisted REST APIs rather than trusting socket events. Clients reconnect and reload state. Current fan-out is in process; multiple API replicas require shared pub/sub infrastructure.

Photo moderation: uploaded images are sent to the configured adapter. The default policy approves development uploads and leaves production uploads pending. Administrator overview includes pending photos; `PATCH /admin/photos/{id}` accepts status approved/rejected and a moderation reason, recording an audit action. External moderation delivery remains unverified.

Signed-in users may request a fresh verification email with `POST /auth/resend-verification`. Existing valid links remain subject to expiry/single-use behavior; the UI exposes resend when verification is outstanding.

## Phase 9 additions

- `GET /options` returns intentions, prompt list (`{id,text}`), suggested gender identities and orientations, and report categories.
- `PATCH /profile/me` also accepts `intention` (enum or null), `gender_identity` (<=40, nullable), `pronouns` (<=30, nullable), `orientation` (<=40, nullable), `orientation_visible` (bool, default false), `prompts` (array of up to 3 `{id, answer}`; ids from `/options`, unique, answer 1-300 chars) and `message_first` (bool).
- `PATCH /profile/preferences` also accepts optional `intentions` (array of intention values; empty = everyone) and `only_matching_intentions` (bool).
- Discovery profiles now include `intention`, `gender_identity`, `prompts`, `pronouns` (only when set) and `orientation` (only when the owner set `orientation_visible`). `distance` is city-level: bucketed to 5 km (minimum 5), never exact, never coordinates. `GET /discovery` is ordered exact intention match, then compatible/unspecified, then incompatible (excluded when `only_matching_intentions`).
- `POST /discovery/{id}/like` and `/interest` accept an optional body `{ "target": { "kind": "prompt"|"photo", "ref": "<prompt id or photo id>" }, "comment": "<1-300 chars>" }`. The target must be on that profile (400 otherwise); a comment requires a target; passes reject both. On match, comments are inserted as opening messages (subject to the message-first rule).
- `GET /matches` and `GET /matches/{id}` add `state` (`pending` = no messages yet and before expiry, `expired`, `active`), `expires_at` (only while pending), `can_extend`, `can_message`, `message_count`, `first_liker` and `message_first_rule`.
- `POST /matches/{id}/extend` extends a pending match by 72h once (409 if already extended, expired or already messaging).
- `POST /conversations/{id}/messages` returns 410 when the match expired and 403 when both people enabled "I message first" and the sender is not the first liker and no message exists yet.
- `POST /users/{id}/report` accepts optional `category`: fake_profile, harassment, inappropriate_content, scam_or_spam, underage, safety_concern, hate_speech, other (default).
- `GET /verification` returns `{ verified, latest }`. `POST /verification/photo` with `{ photoId }` (one of your approved photos) creates a pending photo verification (409 if pending or already verified).
- Admin: `GET /admin/overview` adds `pendingVerifications`; `PATCH /admin/verifications/{id}` with `{ status: "verified"|"rejected", reason }` records the review, updates `profiles.verified`, writes moderation and audit rows and notifies the member.
- Migration: `migrations/003_intentions_prompts_safety.sql`.
