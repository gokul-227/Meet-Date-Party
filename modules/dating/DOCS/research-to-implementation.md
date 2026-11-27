# Research to implementation traceability

| Product evidence | Pairly decision | Evidence state |
|---|---|---|
| Discovery card stack, gallery, pass/like/enhanced controls | Reusable profile card/gallery and three server-backed actions | Visible controls observed; actual Tinder engagement never executed |
| Profile editor groups photos/bio/interests/attributes with preview | Saved onboarding and independent profile editor with preview/photo ordering | Editor structure observed; field persistence validated only in Pairly tests |
| Settings groups age/distance/gender, visibility and notifications | Server-validated preferences and privacy settings | Read-only controls observed; algorithm is an independent implementation |
| Matches/Messages navigation and empty state | Unique reciprocal match/conversation and list/empty states | Empty state observed; populated behavior remains a requirement |
| Safety Toolkit report/tips/message-controls entry points | Block/report, safety center and audited moderation | Entry points observed; no real report/block submitted on Tinder |
| Plus/Gold/Platinum entry points | Independent Free/Plus/Premium entitlement model | Tier names/navigation observed; independent provider integration |
| REA target discovery and passive page capture | Recorded tool evidence, no source/private API extraction | Successful exact-origin MCP calls; attach-limited filtered evidence |
| Replica minimal React/Vite workflow | Starter-derived configuration with original design/backend | Official docs/config inspected; canvas and Hub not verified |

The brief is the source for complete backend requirements. Unobserved Tinder semantics are not used as factual claims. See `RESEARCH/tinder-unknowns.md` for unresolved reference behavior.
