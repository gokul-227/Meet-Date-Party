
## creator-admin agent requests (2026-12-04)

### security.ts integration (tier-gated and pay-per-view posts)

Owner of src/lib/security.ts (architect), please integrate `canReadPpvOrTier` from
`src/lib/discovery/creator-access.ts` so PPV and tier gating are enforced everywhere posts are read:

1. In `canRead(authorId, visibility, user)` add an optional 4th parameter `postId?: string`, and as the last step,
   after the existing checks return true, do:
   ```ts
   if (postId && !(await canReadPpvOrTier(postId, user))) return false;
   ```
   (Import: `import { canReadPpvOrTier } from "@/lib/discovery/creator-access";` — creator-access.ts imports only
   `activeSubscription` from security.ts, so add the import as a dynamic `await import(...)` inside canRead if the
   static circular import causes problems.)
2. Pass `post.id` at every `canRead(...)` call site that returns a post body or media (src/lib/queries.ts `feed`,
   media streaming in src/app/api/media, comments/likes in the legacy route).
3. In the legacy `feed()` serializer, when access is denied for a PPV/tier post, return `preview` plus
   `ppvPriceCents` and `tier {id,name,priceCents}` and omit `body` and media ids, so the UI can show "Unlock" (the
   `ppv/:postId` and `ppv?creator=` endpoints already do this).
Rule (documented in creator-access.ts): owner/admin always; tier-gated needs an active subscription whose
priceCents >= tier.priceCents; PPV needs a SUCCEEDED PostPurchase; tier+PPV unlocks with either.

### dispatch.ts: user report endpoint

Please map prefix `"reports-v2": reportsHandler` in src/lib/discovery/dispatch.ts
(`import { adminHandler, reportsHandler } from "./handlers/admin";`). Endpoints: `POST reports-v2`
`{targetType: POST|EVENT|VENUE|COMMUNITY|USER|OUTING|STORY|MESSAGE, targetId, reason}` (signed in, rate-limited
20/hour, de-duplicated per reporter+target while open) and `GET reports-v2/mine`.

### Optional schema follow-ups (not blocking; worked around)

- `PaymentTransaction.subscriptionId` is required, so PPV and tips cannot share that table. They use
  `PostPurchase`/`Tip` status plus the shared `PaymentEvent` idempotency ledger. If one ledger is wanted later, make
  `subscriptionId` optional and add `kind` + `purchaseId`/`tipId`.
- No venue-claim request model exists; admin can only see `Venue.claimedById` and revoke it. A `VenueClaim`
  (venueId, userId, evidence, status PENDING|APPROVED|REJECTED) would allow a proper approve-claims queue.
- No `Event.featured` column: admin "Feature" adds the tag `featured` to `Event.tags`.
- No hidden flag on Event: admin "Hide" sets `visibility = UNLISTED`.

## search agent requests (2026-12-04)

### Post.explicit (18+ creator posts) — worked around
Please add `explicit Boolean @default(false)` to `Post` (+ `@@index([authorId, explicit])` optional). Until then the
flag is a server-controlled `[18+]` prefix on `Post.preview` (src/lib/discovery/adult-content.ts: `isExplicit`,
`markPreview`, `displayPreview`). Migration: `UPDATE "Post" SET explicit = true, preview = trim(substr(preview, 6))
WHERE preview LIKE '[18+]%'`, then switch `isExplicit()` to read the column.

### Tip.postId (optional)
Tips are per creator, not per post, so "no tips on 18+ posts" is enforced only by the absence of post tips. If post
tips are added, call `assertNotMonetizable(isExplicit(post), { tip: true })`.
