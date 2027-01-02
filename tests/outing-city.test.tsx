import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { OutingForm } from "@/components/discovery/outing/outing-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/discovery/shell-widgets", () => ({
  useCity: () => ({ name: "Paris", slug: "paris-fr" }),
  CitySelector: () => <span>Paris</span>,
}));
vi.mock("@/components/discovery/soc-ui", async (original) => ({
  ...await original<typeof import("@/components/discovery/soc-ui")>(),
  useAction: () => ({}),
}));

it("uses the linked city over the saved city and allows changing it", () => {
  const html = renderToStaticMarkup(
    <OutingForm eventId={null} event={null} destination={{ name: "Berlin", slug: "berlin-de" }} />,
  );
  expect(html).toContain("Berlin");
  expect(html).toContain("Change city");
  expect(html).not.toContain("Paris");
});
