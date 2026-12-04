# UI agent: swipe stack, unread badges, 390px mobile pass (2026-12-04)

## Implemented
- Dating swipe stack (`src/components/dating/swipe-deck.tsx` + `.css`): a 3-deep card stack. The top card follows the pointer (rotates up to 15 degrees) and shows LIKE/PASS/INTEREST stamps. Dragging past 30% of the card commits the action; dragging from inner buttons and links is ignored. There are buttons for Rewind, Pass, Enhanced interest and Like. Keys: Left = pass, Right = like, Up = enhanced interest, Backspace = rewind. The keys are ignored in inputs and while a modal is open. There is a dismissible shortcut hint, a polite live-region announcement, and the stack honours reduced motion (no fly-out, no transitions).
- `Discover` in `dating-app.tsx` uses the deck. Rewind is enabled only after a pass and puts the restored profile at the front. The match modal is now `MatchModal`: it focuses the first control, traps Tab, closes on Escape, restores focus and uses aria-labelledby.
- Rewind API: `POST /api/dating/v1/discovery/rewind` in `modules/dating/src/server/app.ts`. It deletes the caller's most recent pass from the last 24h and returns `{rewound, profile|null}`, or 404 when there is nothing to rewind. Test added: "rewind restores the most recent pass only once".
- Unread counts API: `GET /api/unread-counts` -> `{messages, notifications}`. It lives in the new `src/lib/discovery/handlers/unread.ts` and is registered in `dispatch.ts` (a 2-line change). It counts messages from others after `lastReadAt` and notifications with `readAt = null`.
- Shell badges (`social-shell.tsx`): `useUnread` polls every 60s and on window focus. Badges appear on top-bar Messages/Notifications, left-nav Messages/Notifications and mobile-nav Messages. The accessible name becomes "Messages, N unread". Counts above 99 show as "99+".
- 390px pass (`src/components/social-shell-mobile.css`): the shell clips horizontal overflow. At 760px and below the layout is a single column with `minmax(0,1fr)`, `min-width:0` on grid children, long words wrap, and chip and tab rows scroll inside themselves. The bottom nav stays fixed with 44px targets and safe-area padding, and the dating layout fits the screen.

## Tests
- `npx tsc --noEmit`: clean
- `npx vitest run`: 18 files, 220 tests passed
- `cd modules/dating && npm test`: 37 pass, 0 fail
- eslint on the changed files: clean

## Known gaps
- The 390px pass was not checked in a browser (no dev server per the rules). The architect's e2e run should screenshot /home, /discover, /events, /events/:id, /venues, /go-together, /dating and /chats.
- The mobile nav has no Notifications item, so that badge shows only in the top bar and the menu.
