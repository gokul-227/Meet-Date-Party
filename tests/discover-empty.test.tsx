import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DiscoverModule } from "@/components/discovery/discover";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/discovery/shell-widgets", () => ({
  useCity: () => ({ name: "Berlin", slug: "berlin" }),
}));
vi.mock("@/components/discovery/soc-ui", () => ({
  ErrorBox: () => null,
  useApi: () => ({ data: {
    trending: [], upcoming: [], categories: [], totalUpcoming: 0,
    venueCategories: [], communityCount: 0,
  } }),
}));

it("offers alternatives and both submission paths without stacking empty event sections", () => {
  const html = renderToStaticMarkup(<DiscoverModule route="/discover" segments={["discover"]} me={null} />);
  expect(html).toContain("No events listed in the next 30 days");
  expect(html).not.toMatch(/dsc-trend|dsc-cats/);
  for (const href of ["/cities", "/events/new", "/venues/new", "/communities"]) {
    expect(html).toContain(`href="${href}"`);
  }
});
