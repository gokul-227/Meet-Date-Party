import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DiscoverModule } from "@/components/discovery/discover";

const city = vi.hoisted(() => vi.fn<() => { name: string; slug: string } | null>());
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/discover" }));
vi.mock("@/components/discovery/shell-widgets", () => ({
  useCity: city,
  CitySelector: () => null,
}));
vi.mock("@/components/discovery/soc-ui", () => ({
  ErrorBox: () => null,
  useApi: () => ({ data: {
    trending: [], upcoming: [], categories: [], totalUpcoming: 0,
    venueCategories: [], communityCount: 0,
  } }),
}));

it("offers alternatives and both submission paths without stacking empty event sections", () => {
  city.mockReturnValue({ name: "Berlin", slug: "berlin-de" });
  const html = renderToStaticMarkup(<DiscoverModule route="/discover" segments={["discover"]} me={null} />);
  expect(html).toContain("No events listed in the next 30 days");
  expect(html).not.toMatch(/dsc-trend|dsc-cats/);
  for (const href of ["/go-together/new?city=berlin-de", "/cities", "/events/new", "/venues/new", "/communities"]) {
    expect(html).toContain(`href="${href}"`);
  }
});

it("does not suggest a local outing before a city is selected", () => {
  city.mockReturnValue(null);
  const html = renderToStaticMarkup(<DiscoverModule route="/discover" segments={["discover"]} me={null} />);
  expect(html).not.toContain('href="/go-together/new');
  expect(html).toContain('href="/cities"');
});
