// A short confetti burst for a finished job (going to an event, publishing one, creating a community).
// Decorative only: the words on screen still say what happened. Nothing runs with reduced motion.

const COLOURS = ["#ff2d7a", "#e4004f", "#ff5a1f", "#ffd166", "#7c3aed", "#2563eb"];

export function prefersReducedMotion(): boolean {
  return typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Bursts from the centre of `from` (or the middle of the screen). Returns the layer, or null when skipped. */
export function celebrate(from?: Element | null, pieces = 18): HTMLElement | null {
  if (typeof document === "undefined" || prefersReducedMotion()) return null;
  const box = from?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : window.innerHeight / 3;
  const layer = document.createElement("div");
  layer.className = "mdp-confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < pieces; i++) {
    const s = document.createElement("span");
    const angle = (Math.PI * 2 * i) / pieces + (i % 2 ? 0.25 : -0.15);
    const dist = 60 + (i % 5) * 18;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.background = COLOURS[i % COLOURS.length];
    s.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
    s.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist - 30)}px`);
    s.style.setProperty("--rot", `${(i * 47) % 360}deg`);
    layer.appendChild(s);
  }
  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), 1100);
  return layer;
}

const PENDING = "mdp-celebrate";
/** For a job that ends on another page (a full page load): the next page bursts once when it opens. */
export function celebrateAfterNavigation() {
  try { sessionStorage.setItem(PENDING, "1"); } catch { /* storage off: no burst, nothing else changes */ }
}
/** Called once by the shell when a page opens. */
export function consumePendingCelebration(): boolean {
  try {
    if (sessionStorage.getItem(PENDING) !== "1") return false;
    sessionStorage.removeItem(PENDING);
  } catch { return false; }
  celebrate();
  return true;
}
