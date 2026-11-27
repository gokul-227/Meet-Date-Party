# Feature matrix

| Feature | Observed behavior | UI elements | User flow | Pairly implementation | Evidence |
|---|---|---|---|---|---|
| Discovery | Card stack and controls | Carousel, action buttons | Browse -> act | Database eligibility feed | Chrome /app/recs |
| Profile | Edit and preview | Photos, bio, attributes | Profile -> edit | Validated saved onboarding/profile | Chrome /app/profile/edit |
| Messaging | Empty state only | Matches/Messages tabs | Match -> conversation | Authorized WebSocket + history | Chrome Messages; implementation requirement |
| Safety | Toolkit dialog | Report, tips, controls | Open toolkit | Block/report and admin moderation | Chrome Safety Toolkit |
| Subscriptions | Tier entry points | Plus/Gold/Platinum links | Upgrade | Independent Plus/Premium Stripe sandbox | Chrome sidebar; provider lifecycle unobserved |
| Settings | Grouped preferences | Sliders, switches | Profile -> preferences | Server-validated preferences | Chrome profile sidebar |
