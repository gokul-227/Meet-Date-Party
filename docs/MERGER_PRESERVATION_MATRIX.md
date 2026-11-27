# Meet-Date-Party integration and preservation matrix

Requirements baseline: preserve the existing FollowersOnly creator/subscription app and Pairly matchmaking app; expose both as one application and account, with an original Facebook-inspired frontend. This is an integration of existing functions, not replacement with representative mock screens.

## Architecture contract

- Existing Next.js/Prisma creator services and their database remain authoritative for creator content, payment records and shared accounts.
- Pairly domain services are retained inside `modules/dating/`, with a distinct database to avoid rewriting or colliding with existing money/content records.
- Public entry point and browser origin are the Next.js app. Dating screens live under `/dating/`; dating APIs are proxied under `/api/dating/v1/`.
- The FollowersOnly session is the shared sign-in. The dating service validates it against the shared-account database. A user must explicitly provide an adult date of birth before dating enrollment.
- Existing standalone Pairly identities must not be merged merely because an email address matches. Linking must verify credentials and ownership explicitly.
- Shared navigation links to all retained destinations; shared branding is Meet-Date-Party. Facebook reference work is limited to visible frontend UI/UX. No Facebook account actions, source code or private infrastructure are part of this task.

## Feature preservation

| Existing area | Retained routes/operations | Preservation acceptance |
|---|---|---|
| Public/identity | `/`, `/about`, `/creators`, `/terms`, `/privacy`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | Existing public information, signup/login/recovery and verification remain usable |
| Feed/content | `/home`, `/feed`, `/bookmarks`, post detail/previews, likes, comments, saved items | Actual records, private media gates, pagination and interactions preserved |
| Creator discovery | `/explore`, `/search`, `/[username]`, `/[username]/posts`, `/[username]/media` | Search/category/free filters, creator profiles, public/private content and follow actions retained |
| Creator business | `/creator/dashboard`, `/creator/posts`, `/creator/posts/new`, `/creator/subscribers`, `/creator/earnings`, `/creator/analytics`, `/creator/settings` | Publishing/editing/drafts/deletion, consent, uploads, subscriber/financial aggregates and settings retained |
| Creator messaging | `/messages`, `/creator/messages` | Existing direct conversations, memberships, history, media and unread/read state remain intact |
| Creator monetization | `/subscriptions`, existing checkout/webhook/refund/renewal/cancel APIs | Sandbox lifecycle and recorded balances remain separate from dating memberships; no invented charge or payout |
| Community administration | `/admin`, `/admin/users`, `/admin/creators`, `/admin/reports`, `/admin/content`, `/admin/transactions` | Existing RBAC, suspension/restoration, verification/content/report review and audit records retained |
| Shared settings | `/settings`, `/notifications`, local verification/recovery outbox | Account profile/preferences/password/session state preserved |
| Dating enrollment/profile | `/dating/onboarding`, `/dating/profile`, `/dating/profile/edit`, private media APIs | Adult eligibility, saved progress, name/bio/interests/attributes/photos/order/preview and location consent retained |
| Dating discovery | `/dating/discover`, `/dating/people/:id`, `/dating/preferences` | Backend reciprocal preference/age/distance filtering, gallery, like/pass/enhanced interest and empty/error states retained |
| Dating matching | `/dating/likes`, `/dating/matches`, matching APIs | One-sided likes, premium gates, mutual canonical unique matches, history, unmatch and blocking restrictions retained |
| Dating messaging | `/dating/messages`, `/dating/messages/:id` | Active-match-only real-time messages, timestamps, read/delivery receipts, typing, unread counts and reconnect retained |
| Dating trust/settings | `/dating/settings`, `/dating/notifications`, `/dating/safety`, `/dating/account` | Block/report, privacy/location/notification preferences, moderation and dating profile deactivation remain meaningful |
| Dating memberships/admin | `/dating/plans`, `/dating/checkout`, `/dating/admin` | Plus/Premium entitlements, provider-verified sandbox architecture and protected moderation/photo review retained |

## Evidence boundaries

A route appearing in this matrix is a requirement, not a claim of passing verification. Executed results and unresolved gaps are recorded in `MERGER_VERIFICATION.md`. The standalone Pairly and FollowersOnly historical test reports are baselines; new integration must be reverified against the resulting tree.

## Isolation and recovery

The existing local creator PostgreSQL cluster was found stopped and has been restarted on loopback **55440**, because Pairly's dedicated Docker database already occupied **55439**. Existing creator data (21 users at inspection) and its three applied migrations were preserved. The existing `.env` was not overwritten by QA. Runtime configuration must point creator `DATABASE_URL` and dating `UNIFIED_DATABASE_URL` to the creator database; dating `DATABASE_URL` remains its own dedicated database.

Remote/local repository rename belongs to the lead integration step after checks. No QA operation renames, publishes or deletes an unrelated repository or database.

## Verified preservation checkpoints

The integrated creator suite passed18 unit checks and six API/browser journeys covering36 authorized routes and six widths. Dating passed31 checks (22 existing domain and nine unified identity/session checks). A shared frontend scan passed ten route/viewport combinations with zero detected axe violations. The final new merged browser suite and final source release checks are lead-owned; consult `MERGER_VERIFICATION.md` for their exact completion state.
