# Meet-Date-Party integration

Preserve FollowersOnly's creator/subscriber/admin system and Pairly's dating system. Keep one shared Next.js frontend origin and FollowersOnly account/session. Dating remains an isolated Fastify/PostgreSQL domain behind same-origin /api/dating/v1, with explicit identity mapping rather than email-based account takeover. No iframe or independent dating sign-in. Existing Pairly accounts can be explicitly linked using credentials; adult dating setup requires an actual birth date.

Original repositories/data remain available during integration. Rename the existing Followers_Only GitHub repository after checks, preserving privacy/history and unrelated repositories. Local directory rename occurs after agents finish.

## Preservation gates
- Legacy authentication/feed/creator discovery/profiles/posts/media/likes/comments/bookmarks/follows/subscriptions/sandbox billing/messages/notifications/settings/studio/analytics/earnings/admin remain accessible.
- Dating onboarding/preferences/photos/discovery/likes/matching/chat/receipts/typing/block/report/notifications/plans/entitlements/moderation remain connected.
- Shared session: logout, suspension and expiry deny dating access too. Original independent backend tests remain runnable.
- Shared Facebook-inspired original shell: top navigation/search, blue/white/gray palette, left destinations, central feed/content, right recommendations/contacts, mobile menu.
- Existing data stays in its databases; migrations are additive. No paid transactions or personal social actions.

## Verification
Run legacy unit/API/browser checks, dating backend checks and new unified end-to-end journeys; inspect desktop/mobile screenshots and accessibility. Document external provider gates and any unresolved features explicitly.
