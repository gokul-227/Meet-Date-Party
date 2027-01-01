// Keyboard focus is never hidden under a fixed or sticky bar (WCAG 2.4.11, F092). Pure helpers, unit-tested in
// tests/phone-join-bar.test.ts; components/ui/focus-clear.tsx applies them in the browser.
type Box = { top: number; bottom: number };
const GAP = 16;

/**
 * How far to scroll (positive = down) so `target` is clear of `bar`, which covers it. A bar in the lower half of
 * the viewport (tab bar, RSVP bar) pushes the target up; one in the upper half (top bar) pushes it down.
 */
export function clearanceFor(target: Box, bar: Box, viewportHeight: number): number {
  const lower = (bar.top + bar.bottom) / 2 > viewportHeight / 2;
  return lower ? target.bottom - bar.top + GAP : -(bar.bottom - target.top + GAP);
}
