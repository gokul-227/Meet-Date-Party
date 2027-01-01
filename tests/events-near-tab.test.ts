import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("never leaves Near centre as a dead, disabled tab: without a city it opens the city picker", () => {
  const src = readFileSync("src/components/discovery/ev-discover.tsx", "utf8");
  const end = src.indexOf("Near centre\n");
  const chip = src.slice(src.lastIndexOf("<button", end), end);
  expect(chip).not.toContain("disabled=");
  expect(chip).toContain("chooseCityFirst()");
  expect(src).toContain('className="ev-citypick"');
});

it("shows Going on event cards at full strength", () => {
  expect(readFileSync("src/app/discovery-events.css", "utf8")).toContain(".ev-card__btn.is-on:disabled, .ev-bm-on:disabled { opacity: 1;");
});
