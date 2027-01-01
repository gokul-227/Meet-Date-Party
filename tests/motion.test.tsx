import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CountUp, countFrame, Marquee, MotionStage } from "@/components/motion";

const css = readFileSync("src/app/motion.css", "utf8");
const tokens = readFileSync("src/app/tokens.css", "utf8");

it("has four motion durations and two easings, all zero with reduced motion", () => {
  for (const [name, ms] of [["--motion-1", 120], ["--motion-2", 200], ["--motion-3", 400], ["--motion-4", 700]] as const) {
    expect(tokens).toContain(`${name}: ${ms}ms`);
    expect(tokens).toContain(`${name}: 0ms`);
  }
  expect(tokens).toMatch(/--ease-glide:/);
  expect(tokens).toMatch(/--ease-bounce:/);
});

it("runs loops and reveals only when motion is allowed, and animates only transform, opacity or the hero background", () => {
  const allowed = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  for (const name of ["mo-aurora", "mo-float", "mo-marquee", "mo-reveal"]) expect(allowed).toContain(`animation: ${name}`);
  const keyframes = css.match(/@keyframes [\s\S]*?\n}/g) ?? [];
  for (const block of keyframes) {
    const props = [...block.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
    for (const p of props) expect(["transform", "opacity", "background-position", "stroke-dashoffset"], block).toContain(p);
  }
  expect(css).toMatch(/@supports \(animation-timeline: view\(\)\)/);
});

it("gives every moving stage and marquee a pause button and hides the loop copy from assistive tech", () => {
  const stage = renderToStaticMarkup(<MotionStage pauseLabel="party lights"><p>Hi</p></MotionStage>);
  expect(stage).toContain('aria-label="Pause party lights"');
  expect(stage).toContain('aria-pressed="false"');
  const row = renderToStaticMarkup(
    <Marquee label="Events this week">
      <span>One</span>
      <span>Two</span>
    </Marquee>,
  );
  expect(row).toContain('aria-label="Events this week"');
  expect(row.match(/data-clone=""/g)).toHaveLength(2);
  expect(row.match(/aria-hidden="true" inert=""/g)).toHaveLength(2);
  expect(row).toContain('aria-label="Pause Events this week"');
});

it("renders the true number on the server and counts with an easing that ends on it", () => {
  expect(renderToStaticMarkup(<CountUp value={1234} />)).toContain("1,234");
  expect(countFrame(1234, 0)).toBe(0);
  expect(countFrame(1234, 0.5)).toBeGreaterThan(617);
  expect(countFrame(1234, 1)).toBe(1234);
  expect(countFrame(1234, 2)).toBe(1234);
});
