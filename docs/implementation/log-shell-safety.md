# Wave 2: shell, safety and cross-app blocks (2026-12-06)

Not committed or deployed (wave 1 is commit 05e550b). Scope: shell, ui primitives, settings, block/notification plumbing.
Admin and events/venues/discover/nightlife files were left to their agents, apart from the one-line `confirm` swaps asked for.

## 1. Navigation
| Change | File |
| --- | --- |
| Phone bottom bar is now Home, Events, Dating, Messages (unread badge), Menu. Go Together moved into the menu drawer (it was already listed there). Messages is active on `/messages`, `/creator/messages` and `/chats`. While the drawer is open only Menu is highlighted. | `src/components/social-shell.tsx` |
| Header bell with the unread badge shows at every width (was hidden under 900px). The header Messages button now hides under 900px, because the bottom bar has it. | same |
| Desktop: the centre tabs use the same order as the bottom bar (Home, Events, Dating, then Discover places, Go Together, Communities). Messages and the bell sit on the right at every width. | same |
| All routes and deep links are unchanged; only the link order and placement changed. | |

Measured (signed in, `tests/wave2-shell-screens.mjs`): bottom-bar items 64-78 x 55px; header bell 44x44 on phones; bar height 56px + `env(safe-area-inset-bottom)` (unchanged); `aria-current="page"` on the active item; no horizontal overflow at 320, 390 or 1440 in either theme.

## 2. Confirm dialog and toasts
- `ToastProvider` and `ConfirmProvider` are mounted once in `src/app/layout.tsx`, so the social shell, dating and the admin console all get them.
- The toast region is now labelled "Status messages" (it was "Notifications", which clashed with the bell).
- `window.confirm` was replaced with `useConfirm` (danger style, a named action and its consequence) in `discovery/communities.tsx` (delete community), `go-together.tsx` (cancel outing), `ev-manage.tsx` (cancel event), `soc-stories.tsx` (delete story) and `admin/sources.tsx` (merge duplicates). In admin/sources this is the call itself plus the import and hook lines it needs; nothing else changed there.

## 3. Unified blocks (social app and dating)
The main DB's `UserBlock` table is the source of truth for every pair where both people have linked accounts. Dating mirrors it into its own `blocks` table, which every dating query already checks: discovery, likes, the match and conversation membership, and messages.
- Migration `modules/dating/migrations/005_shared_blocks.sql` is additive: `blocks.shared_synced_at` plus an index on `target_id`.
- `syncSharedBlocks()` in `modules/dating/src/server/unified.ts` runs inside `mapped()`, so it runs on every authenticated unified request and on WebSocket delivery checks. It works on both the blocker and the blocked person:
  1. Local rows with `shared_synced_at` NULL are pushed to `UserBlock`. This is the backfill for dating blocks; they are never dropped.
  2. `UserBlock` rows missing locally are inserted, and they end the active match.
  3. Synced local rows that are gone from `UserBlock` were unblocked in the social app, so they are deleted.
- Blocking in dating (`POST /users/:id/block`) also writes `UserBlock`. Unblocking (`DELETE`) removes the person's own row in both places.
- Backfill for all linked accounts, in both directions: `cd modules/dating && npx tsx scripts/backfill-blocks.ts` (needs `DATABASE_URL` and `UNIFIED_DATABASE_URL`). It is idempotent, and the per-request sync would do the same work lazily.
- Social-side enforcement (`src/lib/security.ts` `isBlockedEitherWay`):
  - `canViewProfile` now returns false when either person has blocked the other (admins are exempt). This covers profiles, posts that go through `canRead`, and starting a conversation.
  - Sending a message is refused when either side has blocked the other (`api/[...path]/route.ts`).
  - The inbox hides those conversations (`src/lib/queries.ts`).
  - Discovery, social, communities, outings and events already used `blockedIds`.

## 4. Dating notifications in the main bell
`notify()` in dating is unchanged: same row, same preference gate, same WebSocket path. When dating actually stores a notification of kind like, match or message, `mirrorToBell()` also inserts a main `Notification` row:

| Dating kind | Main `type` | Link |
| --- | --- | --- |
| like | `dating_like` | `/dating/likes` |
| match | `dating_match` | `/dating/matches` |
| message | `dating_message` | `/dating/messages` |

The text is the dating text prefixed "Dating: ". The copy is best effort: it runs on `setImmediate` after the dating transaction, and an error is only logged. The account, photo and subscription kinds are not copied. `/notifications` has icons for the three new types.

## 5. Theme
`/settings` has an Appearance section (a nav entry plus a card) with the same `ThemeToggle` (System / Light / Dark). Every toggle on the page now stays in sync through an `mdp-theme-change` event (`src/components/ui/theme.tsx`).

## Tests
- Dating (`modules/dating/tests/unified.test.ts`; the test social schema now has `UserBlock` and `Notification`):
  - a social block refuses messages from both people and hides discovery, and unblocking lifts it;
  - a dating block is written to `UserBlock`, and unblocking removes it;
  - the backfill works in both directions, keeps pre-migration blocks, ends matches and is idempotent;
  - the bell mirror copies like, match and message only.
- Main: `tests/unified-blocks.test.ts` covers the both-ways check, profile hiding (admins exempt) and the inbox filter. `tests/security-review.test.ts` mock gained `userBlock`.

## Verification
- `typecheck` clean (a transient error in the admin agent's in-progress `src/lib/admin/billing.ts` cleared on re-run).
- `typecheck:dating` clean. `lint` 0 errors (23 existing warnings).
- `test` 47 files, 558 tests pass. `test:dating` 43/43 pass.
- `build` succeeds.
- The local main DB (55440) needed the admin agent's pending additive migration `20261217090000_staff_roles` before the DB tests could run. I applied it locally with `prisma migrate deploy`.
- Screenshots in `.screenshots/wave2-shell/`: home, events, messages and settings at 390, 320 and 1440 in light and dark, plus the open menu at 390 and 320. Reviewed. The round "N" at bottom left is the Next dev indicator, not the app.

## Deploy notes
1. Run the dating migration (`npm run dating:migrate`).
2. Optionally run `scripts/backfill-blocks.ts` once on the VM.
3. The main DB needs no migration for this work.

## Owner follow-up (2026-12-06)
- Keep one shared block. Unblock confirmations: social (Go Together > Blocked people) says "This also unblocks them in Dating"; dating (Safety > blocked list) says "This also unblocks them in the Meet-Date-Party social app". Both use `useConfirm`.
- Bell: likes stay anonymous ("Dating: Someone liked you", `/dating/likes`); matches name the person ("Dating: You matched with Alex", `/dating/matches`); messages are grouped into one unread item per conversation ("Dating: 3 new messages from Alex", `/dating/messages/<conversationId>`), updated in place under a per-conversation advisory lock; once read, the next message starts a new item. `notify()` takes an optional bell context (peer, conversation); dating's own rows and texts are unchanged.
- Blocked conversations stay hidden from the inbox (as built).
- Checks: typecheck, typecheck:dating clean; lint 0 errors; test 558/558; test:dating 43/43 (the local dating DB container had stopped and was restarted).

## QUESTIONS FOR OWNER
None open; the four earlier questions were answered in the follow-up above.
