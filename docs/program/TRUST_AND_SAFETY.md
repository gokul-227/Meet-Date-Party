# Trust and safety

Owner: creator-admin agent (phase 16 and PART 9). Status: sandbox. This document records the platform's stance and
operating processes; it is not legal advice and must be reviewed by the owner before production launch.

## 1. Age assurance

- Every account self-declares 18+ at registration (`User.ageConfirmedAt` is required). The whole platform is
  18+ only.
- Self-declaration is not enough for adult content or creator monetization in markets that require stronger
  checks (for example the UK Online Safety Act, EU DSA guidance, several US states). The `AgeVerification` table
  holds stronger checks (`method` SELF_DECLARED | DOCUMENT_REVIEW | PROVIDER). Admins review the queue at
  `/admin/age` (approve/reject, audited, the member is notified).
- No third-party age-assurance provider is connected. Before production, the owner must pick a certified provider
  (facial age estimation or document checks), and document reviews must store no images beyond the retention
  period agreed with counsel.
- Creators must be verified (`CreatorProfile.verification = APPROVED`) before publishing or monetizing in
  production (`requireProductionCreatorApproval`, `PRODUCTION_SAFETY_APPROVED`).

## 2. Adult content gating

- 18+ events (`Event.isAdult`) and adult venues (`Venue.adultOnly`, categories STRIP_CLUB and ADULT_VENUE) are
  hidden unless the viewer is signed in AND opts in with the `?adult=1` filter (ADR-005).
- Adult events and venues are never listed in `sitemap.xml`, and private areas are disallowed in `robots.txt`.
- Creator posts can be gated by subscription, membership tier or pay-per-view. Gating is enforced server-side
  (`canRead` + `canReadPpvOrTier`); locked bodies are never sent to the client.
- Explicit sexual content is not permitted on public surfaces (feeds, discovery, city pages) regardless of
  gating.

## 3. Reporting and moderation

- Members report posts, events, venues, communities, users, outings, stories and messages through
  `POST /api/reports-v2` (rate-limited, de-duplicated). Legacy post reports still work.
- Moderators work one unified queue at `/admin/moderation`: resolve with REMOVE_CONTENT (post removed, event
  canceled and unlisted, venue hidden, community removed, outing canceled, story expired, message redacted),
  SUSPEND_USER (account suspended and all sessions revoked; administrators cannot be suspended there), or no
  action; or dismiss. Every decision writes an `AuditLog` row and notifies the reporter.
- Keyword screen: `screenText()` / `screen()` in `src/lib/discovery/admin-moderation.ts` (whole-word, case,
  accent and leet-insensitive). Terms are configured in PlatformSetting `moderation.blockedTerms` at
  `/admin/config`. The creator module already uses it for tier text and tip notes; other modules may call it.
- Rate limits: `limitFor(kind, userId)` presets (report, message, post, submission, payment) on top of the
  database-backed `rateLimit()`.

## 4. Non-consensual intimate imagery (NCII) takedown

1. Intake: any person (member or not) may report NCII through the in-product Report action or the support
   address published in the Terms. Reports about intimate imagery are treated as priority.
2. Triage within 24 hours (target: 2 hours): a moderator removes the content (REMOVE_CONTENT) as soon as the
   report is plausible. Removal first, investigation after. Media stays in private storage only for the evidence
   period required by law, then is deleted.
3. Account action: the uploader is suspended pending review; repeat or deliberate uploads mean a permanent ban.
4. Hash blocking: before production, integrate a hash-matching service (for example StopNCII.org hashes or
   PhotoDNA) so the same image cannot be re-uploaded. Not yet implemented.
5. Reporter communication: the reporter is notified of the outcome; legal requests (police, court orders) go to
   the owner.
6. Every step is recorded in the audit log (`admin.report.resolve`, `admin.user.suspend`).
7. Creators confirm consent for every post (`Post.consentConfirmed`); missing or false consent is grounds for
   removal.

## 5. Payment-provider compliance gate

- Payments are sandbox only (ADR-009). `PAYMENT_MODE` must equal `sandbox`, otherwise every payment path
  (subscriptions, tiers, PPV, tips) returns 503 "Production billing is not enabled."
- Every state change to SUCCEEDED/FAILED/REFUNDED comes from an HMAC-SHA256 signed provider event
  (`PAYMENT_WEBHOOK_SECRET`), checked for a 5-minute timestamp window and recorded once in `PaymentEvent`
  (idempotent; conflicting replays return 409).
- Payouts are recorded and reviewed at `/admin/payouts`; approval moves no money in sandbox.
- Before any real payments, the owner must: choose a provider that accepts the platform's category (adult-
  adjacent creator content is restricted by most card networks and requires a high-risk merchant account and
  Mastercard/Visa adult-content standards: age and identity verification of every creator, consent records for
  every person depicted, pre-publication review or real-time monitoring, complaint handling within 7 days);
  complete KYC for payouts; set `PRODUCTION_SAFETY_APPROVED=true`; and record the approval in
  ARCHITECTURE_DECISIONS.md.
- Platform fee: PlatformSetting `creator.platformFeePercent` (default 20). Earnings = gross of succeeded
  subscription payments, PPV purchases and tips; fee rounded to the cent per month; net = gross - fee; available
  for payout = net - all non-rejected payouts.
