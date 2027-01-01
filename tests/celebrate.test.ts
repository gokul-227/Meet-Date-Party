import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { celebrate, celebrateAfterNavigation, consumePendingCelebration } from "@/lib/celebrate";

// No DOM library in this repo: a tiny stand-in for the few calls celebrate() makes.
type El = { className: string; attrs: Record<string, string>; children: El[]; style: Record<string, string> & { setProperty(k: string, v: string): void }; setAttribute(k: string, v: string): void; appendChild(c: El): void; remove(): void; getAttribute(k: string): string };
let body: El;
const el = (): El => {
  const e: El = {
    className: "", attrs: {}, children: [],
    style: Object.assign({}, { setProperty(k: string, v: string) { (e.style as Record<string, unknown>)[k] = v; } }) as El["style"],
    setAttribute: (k, v) => { e.attrs[k] = v; }, getAttribute: (k) => e.attrs[k],
    appendChild: (c) => { e.children.push(c); }, remove: () => { body.children = body.children.filter((x) => x !== e); },
  };
  return e;
};
const store = new Map<string, string>();
const setup = (reduce: boolean) => {
  body = el();
  vi.stubGlobal("document", { createElement: el, body });
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal("window", { innerWidth: 400, innerHeight: 800, setTimeout, matchMedia: (q: string) => ({ matches: reduce && q.includes("reduce") }) });
};
beforeEach(() => store.clear());
afterEach(() => vi.unstubAllGlobals());

it("bursts decorative confetti that removes itself", () => {
  vi.useFakeTimers();
  setup(false);
  const layer = celebrate(null, 12) as unknown as El;
  expect(layer.getAttribute("aria-hidden")).toBe("true");
  expect(layer.children).toHaveLength(12);
  expect(body.children).toHaveLength(1);
  vi.advanceTimersByTime(1200);
  expect(body.children).toHaveLength(0);
  vi.useRealTimers();
});

it("does nothing when the person prefers reduced motion", () => {
  setup(true);
  expect(celebrate()).toBeNull();
  expect(body.children).toHaveLength(0);
});

it("carries one burst across a full page load, once", () => {
  setup(false);
  celebrateAfterNavigation();
  expect(consumePendingCelebration()).toBe(true);
  expect(consumePendingCelebration()).toBe(false);
});
