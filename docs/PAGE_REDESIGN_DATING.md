# Dating redesign: route and screen inventory

Served UI: `src/app/dating/[[...slug]]/page.tsx` loads `src/components/dating/*` (a client app with its own router under
`/dating`) inside the shared `SocialShell`. Styles: `src/app/dating.css`, every class starts with `dt-`.

Not served in production (kept, not edited): `modules/dating/src/client/*` (`main.tsx`, `api.ts`, `styles.css`),
`modules/dating/index.html`, `modules/dating/vite.config.ts` and `modules/dating/public/*`. This is the old standalone app.
The Docker image only copies `modules/dating/src/server`, and the service serves static files only when it runs without the
shared account database.

| Screen | Route | Status |
|---|---|---|
| Frame: rail, phone tabs, notices | all | done |
| Discover: deck, details, matches, filters, match and limit dialogs, empty, loading, error | `/dating/discover` | done |
| Person profile, not available, report and block | `/dating/people/:id` | done |
| Preferences (filters) | `/dating/preferences` | done |
| Likes: received, gated, sent | `/dating/likes` | to do |
| Matches | `/dating/matches` | to do |
| Chats list and chat | `/dating/messages`, `/dating/messages/:id` | to do |
| Onboarding (13 steps, photos) | `/dating/onboarding` | to do |
| Own profile | `/dating/profile` | to do |
| Edit profile | `/dating/profile/edit` | to do |
| Settings and pause | `/dating/settings` | to do |
| Account and delete | `/dating/account` | to do |
| Notifications | `/dating/notifications` | to do |
| Membership and checkout return | `/dating/plans`, `/dating/checkout` | to do |
| Safety center, report, block list, verification, date plans | `/dating/safety` | to do |
| Staff moderation | `/dating/admin` | to do |
| Entry (date of birth), loading, error, suspended, pending deletion | any route | to do |
| Page not found | any unknown route | done |
