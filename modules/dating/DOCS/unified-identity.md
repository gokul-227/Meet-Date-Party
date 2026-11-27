# Unified identity contract

The merged server enables shared authentication when `UNIFIED_DATABASE_URL` is configured. This points to the existing creator/social PostgreSQL database; `DATABASE_URL` continues to point to the preserved dating database. The two data domains keep their existing migrations and identifiers.

- `fo_session` is the only accepted login credential in merged mode. It is hashed and checked against social `Session` and `User` rows for expiry and suspension on every authenticated request.
- `/api/v1/unified/me` returns `{enrollmentRequired, datingUserId, account:{id,name,email,emailVerified}}` without exposing account password hashes or session tokens.
- `/api/v1/unified/enroll` accepts `{dob}` for explicit adult dating enrollment. The social app's age confirmation is not treated as a birth date. Enrollment creates a new dating UUID, profile and preferences plus an `identity_links` row.
- `/api/v1/unified/link` accepts `{email,password}` for explicit linking of an existing dating account. It requires both an active social session and valid existing dating credentials. Equal emails alone never establish a link. Existing dating photos, likes, matches, conversations, notifications and subscriptions retain their UUID foreign keys. Old dating-only sessions and recovery tokens are revoked after linking.
- Dating email verification and administrative role are synchronized from the shared authority. A dating-only suspension is still enforced and cannot be bypassed by enrolling again.
- Ordinary standalone `/auth/*` operations are disabled while unified mode is enabled. Shared login, password reset, verification and logout use the social account routes.
- Shared logout/expiry/suspension rejects subsequent dating requests. WebSocket incoming actions and outgoing deliveries revalidate the shared session; revoked sockets are closed before a new event is delivered.
- Dating account removal validates the shared password and removes/anonymizes the dating profile, matches and its identity link. It does not delete creator posts, subscriptions, purchases, social messages or the shared account. The integrated UI must label this action as removal of the dating profile.

The public Next server routes `/api/dating/v1/*` to the loopback dating API `/api/v1/*`, including the WebSocket endpoint. `APP_ORIGIN` must be the public shared application origin so Origin checks remain effective. Never expose the internal service separately to untrusted networks.

Tests in `tests/unified.test.ts` create isolated synthetic social/dating schemas. They cover account takeover boundaries, explicit linking, duplicate enrollment, authoritative verification/roles and immediate shared-session revocation. They do not require or alter real accounts.
