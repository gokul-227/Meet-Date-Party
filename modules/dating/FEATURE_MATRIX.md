# Feature matrix

| Feature | Observed behavior | UI elements | User flow | Pairly implementation | Evidence |
|---|---|---|---|---|---|
| Discovery | Card stack and controls | Carousel, action buttons | Browse -> act | Database eligibility feed | Chrome /app/recs |
| Profile | Edit and preview | Photos, bio, attributes | Profile -> edit | Validated saved onboarding/profile | Chrome /app/profile/edit |
| Messaging | Empty state only | Matches/Messages tabs | Match -> conversation | Authorized WebSocket + history | Chrome Messages; implementation requirement |
| Safety | Toolkit dialog | Report, tips, controls | Open toolkit | Block/report and admin moderation | Chrome Safety Toolkit |
| Subscriptions | Tier entry points | Plus/Gold/Platinum links | Upgrade | Independent Plus/Premium Stripe sandbox | Chrome sidebar; provider lifecycle unobserved |
| Settings | Grouped preferences | Sliders, switches | Profile -> preferences | Server-validated preferences | Chrome profile sidebar |

## Phase 9 additions (intent, inclusion, prompts, safety)

| Feature | Competitor reference | Pairly implementation | Tests |
|---|---|---|---|
| Relationship intentions | Hinge "Dating intentions", Tinder "Relationship goals", Feeld open intents | `profiles.intention` (long_term, long_term_open_short, short_term_fun, new_friends, figuring_it_out, event_companion); pill on cards; ranking exact > compatible > incompatible; incompatible removed only with `only_matching_intentions`; optional `intentions` filter list | unit + API ranking tests |
| Inclusive identity | Tinder/Hinge/Feeld identity options | `gender` keeps the discovery group (woman/man/nonbinary, "show me" multi-select via `genders`); free-text `gender_identity` with suggested list; optional `pronouns` shown when set; `orientation` private unless `orientation_visible` | API privacy test |
| City-level distance | All | Coordinates never returned; distance bucketed to 5 km (`coarseDistance`, minimum 5) and hidden with `hide_distance` | unit + API test |
| Profile prompts | Hinge prompts | Up to 3 of 12 prompts with 1-300 char answers, unique, validated server-side | unit + API test |
| Prompt/photo likes and comments | Hinge "like a specific thing" | `POST /discovery/{id}/like` with `target` and optional `comment`; target must exist on that profile; comments become opening messages on match | API test |
| I message first | Bumble opening rule | `message_first` per user; applies only when both enable it, then the first liker opens; otherwise either may message | unit + API test |
| 72h match expiry | Bumble | New matches get `expires_at` (+72h); state lazily computed (pending/expired/active); first message makes it permanent; one-time `POST /matches/{id}/extend`; expired send returns 410. Pre-existing matches never expire | unit + API test |
| Reports with categories | Tinder/Bumble report flows | `category` enum on reports, shown to admins | API test |
| Photo verification | Tinder/Bumble/Hinge selfie verification | Request on an approved photo creates a pending `verification_records` row (one pending at a time); admin approves/rejects, sets `profiles.verified`, audits and notifies | API test |
| Safety tips, block list, date plans | Bumble/Tinder safety centres | Safety page: tips, block/unblock list, verification panel, "Share date plans" copy-only text summary (nothing sent) | UI |
| Typing indicator | All | Already existed over the authorized WebSocket (`typing` event, rate limited, membership checked); unchanged | existing realtime test |
