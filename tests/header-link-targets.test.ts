import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Section header links ("See all", "This week") rendered 20px tall on phones.
it("gives section header links a 44px tap area without shifting the row", () => {
  const onboarding = readFileSync("src/components/onboarding/onboarding.css", "utf8");
  const social = readFileSync("src/app/discovery-social.css", "utf8");
  expect(onboarding).toMatch(/\.hfy-head a \{[^}]*padding-block: 12px; margin-block: -12px;/);
  expect(social).toMatch(/\.soc-between > a\.soc-link \{[^}]*padding-block: 12px; margin-block: -12px;/);
});
