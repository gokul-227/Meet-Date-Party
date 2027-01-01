import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("never leaves Near centre as a dead, disabled tab: without a city it opens the city picker", () => {
  const src = readFileSync("src/components/discovery/ev-discover.tsx", "utf8");
  const tab = src.slice(src.indexOf('role="tab"'), src.indexOf("</button>", src.indexOf('role="tab"')));
  expect(tab).not.toContain("disabled=");
  expect(tab).toContain("chooseCityFirst()");
  expect(src).toContain('className="ev-citypick"');
});

it("shows Going on event cards at full strength", () => {
  expect(readFileSync("src/app/discovery-events.css", "utf8")).toContain(".ev-card__btn.is-on:disabled, .ev-bm-on:disabled { opacity: 1;");
});
