# Database schema

The source of truth is [001_initial.sql](migrations/001_initial.sql). PostgreSQL UUIDs identify users and product records. Timestamps use `timestamptz`; birth dates use `date`. SQL uses parameter binding.

```mermaid
erDiagram
  users ||--|| profiles : describes
  users ||--|| discovery_preferences : filters
  users ||--o{ profile_photos : owns
  users ||--o{ user_sessions : authenticates
  users ||--o{ auth_tokens : verifies
  users ||--o{ likes : sends
  users ||--o{ passes : excludes
  users ||--o{ matches : participates
  matches ||--|| conversations : opens
  conversations ||--o{ messages : contains
  messages ||--o{ message_receipts : acknowledges
  users ||--o{ notifications : receives
  users ||--o{ subscriptions : purchases
  users ||--o{ blocks : restricts
  users ||--o{ reports : files
  users ||--o{ moderation_actions : moderates
  users ||--o{ verification_records : records
  users ||--o{ audit_events : acts
  users ||--o{ user_interests : selects
  interests ||--o{ user_interests : categorizes
```

| Table | Purpose and constraints |
|---|---|
| `users` | Unique normalized email, scrypt hash, adult DOB constraint, role/status enums, verification flag |
| `profiles` | One row/user; biography, attributes, interests array, private coordinates/consent, visibility, onboarding progress and notification preferences |
| `profile_photos` | User-owned storage keys, ordering and moderation status; index on user/order |
| `discovery_preferences` | Adult age range, distance 1–500 km, selected genders and min≤max constraint |
| `user_sessions` | SHA-256 opaque token identifier and expiry; index on user |
| `auth_tokens` | Hashed one-time verification/reset tokens with expiry |
| `likes`, `passes` | Unique actor/target pair and self-action prevention; received-like index |
| `matches` | Ordered `user_a<user_b`, unique pair, active/ended status/history |
| `conversations` | Exactly one conversation per match through unique match FK |
| `messages` | Nonempty bounded body, author, timestamp, unique author/client identifier for retry safety; history index |
| `message_receipts` | One record/message/recipient; delivery/read timestamps |
| `notifications` | Recipient, event kind, text and read time; recipient/time index |
| `subscriptions` | User, unique provider ID, independent Plus/Premium plan, status and expiry |
| `entitlements` | Free/Plus/Premium feature definitions; server uses active subscription state for gates |
| `billing_events` | Unique provider event ID for webhook idempotency |
| `reports`, `blocks` | Moderation reports; unique directional block with self-block prevention |
| `moderation_actions`, `audit_events` | Auditable actor/action/target records; moderation reason |
| `age_gate_locks` | Shared accounts locked out of dating after an under-18 birth date (account id and time only); lifted by MODERATOR+ staff in the console, audited |
| `verification_records` | Extension point for verification workflow; automatic identity verification is not implemented |
| `interests`, `user_interests` | Normalized taxonomy extension; current profile API stores selected interests in `profiles.interests` |
| `schema_migrations` | Migration filename and applied timestamp |

## Transactions and lifecycle

Registration creates user, profile and preferences together. Mutual actions acquire a pair advisory transaction lock. Match and conversation creation happen in the same transaction as the reciprocal like. Canonical pair uniqueness prevents duplicate matches. Block and unmatch terminate an existing match and retain history. Message creation rechecks active match membership; message client IDs prevent duplicate retries.

Foreign keys generally cascade user-owned product data on physical user deletion. Reports/moderation/audit actor references use `SET NULL` so historical evidence survives. The current account deletion endpoint uses a soft-delete lifecycle: profile anonymization, session/token revocation and match termination. Media and historical message/billing retention require an operational deletion/retention policy before release.

Discovery currently filters candidates in application memory after SQL eligibility checks. It is suitable for local functional verification; production scale needs bounded database geospatial queries, measured indexes and an actual load test.
