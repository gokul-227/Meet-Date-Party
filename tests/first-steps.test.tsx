import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FIRST_STEPS_KEY, FirstSteps, FirstStepsCard, firstStepsHidden, hideFirstSteps } from "@/components/everything/first-steps";

it("shows five first steps, a way to hide them and a link to everything", () => {
  const html = renderToStaticMarkup(<FirstStepsCard onHide={() => {}} />);
  expect(html.match(/class="fst__step"/g)).toHaveLength(5);
  expect(html).toContain('aria-label="Hide first steps"');
  expect(html).toContain('href="/everything"');
});

it("renders nothing on the server, so a hidden card never flashes", () => {
  expect(renderToStaticMarkup(<FirstSteps />)).toBe("");
});

it("remembers the dismissal, and still hides it when storage is refused", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  vi.stubGlobal("document", { getElementById: () => ({ focus: vi.fn() }) });
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw new Error("private mode"); } });
  expect(firstStepsHidden()).toBe(false);
  hideFirstSteps();
  expect(firstStepsHidden()).toBe(true);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  hideFirstSteps();
  expect(store.get(FIRST_STEPS_KEY)).toBe("1");
  vi.unstubAllGlobals();
});
