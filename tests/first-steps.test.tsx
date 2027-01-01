import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FIRST_STEPS_KEY, FirstSteps, FirstStepsCard, firstStepsHidden, hideFirstSteps } from "@/components/everything/first-steps";

it("shows five first steps, a way to hide them and a link to everything", () => {
  const html = renderToStaticMarkup(<FirstStepsCard onHide={() => {}} />);
  expect(html.match(/class="fst__step /g)).toHaveLength(5);
  expect(html).toContain('aria-label="Hide first steps"');
  expect(html).toContain("Pick your city</h2>");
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

it("ticks the steps a member has done and counts them", () => {
  const html = renderToStaticMarkup(<FirstStepsCard onHide={() => {}} done={{ city: true, group: true }} />);
  expect(html).toContain("2 of 5 done");
  expect(html).toContain("Find an event</h2>");
  expect(html.match(/is-done/g)).toHaveLength(2);
  expect(html.match(/\(done\)/g)).toHaveLength(2);
});

it("says when everything is done", () => {
  const all = { city: true, event: true, group: true, together: true, profile: true };
  const html = renderToStaticMarkup(<FirstStepsCard onHide={() => {}} done={all} />);
  expect(html).toContain("You&#x27;re all set");
  expect(html).toContain('href="/everything"');
});
