import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ usePathname: () => "/nightlife" }));
const { AdultToggle } = await import("@/components/discovery/ev-common");

it("offers visitors a sign-in link for 18+ listings instead of a disabled button", () => {
  const html = renderToStaticMarkup(<AdultToggle signedIn={false} on={false} set={() => {}} />);
  expect(html).toContain('href="/login?next=%2Fnightlife"');
  expect(html).toContain("Log in to show 18+");
  expect(html).not.toContain("disabled");
});
