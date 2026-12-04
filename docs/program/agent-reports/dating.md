
## Phase 9 (agent: dating) - intentions, inclusive discovery, prompts, message-first, expiry, safety

### Implemented
1. Relationship intentions (6 values) on the profile; shown as a pill on cards (replaces the hard-coded "Open to something real" pill); discovery ranks exact > compatible/unspecified > incompatible; incompatible (and unspecified) excluded only when "only show matching intentions" is on; optional intention filter list in Preferences.
2. Inclusive discovery: free-text `gender_identity` with suggestions, optional `pronouns` (returned only when set), `orientation` private by default (`orientation_visible`). The existing `gender` (woman/man/nonbinary) stays the discovery group and `genders` is the "show me" multi-select. Distance is city-level: bucketed to 5 km (min 5), coordinates never returned.
3. Hinge-style prompts (up to 3 of 12, unique, 1-300 chars, server-validated). Likes can target a prompt or the main photo with an optional comment; the target is validated against that profile; comments become opening messages when the match forms.
4. "I message first" (applies only when both enable it; then whoever liked first opens; otherwise either may). 72h expiry for new matches with no messages, computed lazily (`matchState`), one-time extend, 410 on sending to an expired match. Pre-existing matches have `expires_at` NULL and never expire.
5. Safety: report categories; photo verification request (pending/verified/rejected in `verification_records`) with admin review in the dating admin (audited, notified, sets `profiles.verified`); Safety page gains a verification panel, safety tips and a copy-only "Share date plans" summary; block/unblock list already existed and is kept.
6. Messaging: conversation UI shows expiry/message-first status, disables the composer with a reason when sending is not allowed, and refreshes match state after sending. Typing indicator already existed over the WebSocket (server `typing` event plus client display), so no change was needed.

### Files
- New: `modules/dating/migrations/003_intentions_prompts_safety.sql`, `modules/dating/src/server/features.ts`, `src/components/dating/phase9.tsx`
- Modified: `modules/dating/src/server/app.ts`, `modules/dating/tests/backend.test.ts` (applies 003, adds 5 tests), `modules/dating/tests/unified.test.ts` (applies 003), `modules/dating/FEATURE_MATRIX.md`, `modules/dating/API_DOCUMENTATION.md`, `src/components/dating/dating-app.tsx`, `src/app/dating.css`

### API routes added or changed
`GET /options`; `GET /verification`; `POST /verification/photo`; `POST /matches/{id}/extend`; `PATCH /admin/verifications/{id}`; extended: `PATCH /profile/me`, `PATCH /profile/preferences`, `GET /discovery`, `POST /discovery/{id}/like|interest`, `GET /matches[/{id}]`, `POST /conversations/{id}/messages`, `POST /users/{id}/report`, `GET /admin/overview`.

### Test results (2026-12-04)
- `npm run dating:migrate`: applied 001, 002, 003 on the local dating DB (127.0.0.1:55439).
- `npm run test:dating`: tests 36, pass 36, fail 0 (31 original + 5 new: rules unit test covering intent ranking, prompt validation, message-first, expiry/extend, distance buckets; profile intent/identity/privacy API test; prompt comment + message-first + expiry/extend API test; single-opt-in message-first + opener test; report categories + photo verification admin review test).
- `npm run typecheck:dating`: passes, no errors.
- `npx tsc --noEmit`: no errors in dating files. `npx eslint src/components/dating/`: 0 errors, 1 warning (`<img>` in the admin verification review, same pattern as the existing PhotoReview).

### Known gaps
- Client option lists in `phase9.tsx` mirror `features.ts` by hand (the server validates; `GET /options` is available if they should be loaded at runtime).
- Photo verification is admin-reviewed against an existing profile photo; there is no live selfie or pose capture.
- The "show me" groups are still the three discovery groups; free-text identities are displayed but don't create new matching groups.
- The browser e2e (Playwright) suite was not run (the architect runs it).
