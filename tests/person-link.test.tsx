// People in lists open a card in place instead of linking to a page only creators have.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PersonLink } from "@/components/people/person-link";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/networking" }));

it("renders a button that opens the card, not a link to /username", () => {
  const user = { id: "u1", name: "Example Person", username: "example" } as Parameters<typeof PersonLink>[0]["user"];
  const html = renderToStaticMarkup(<PersonLink user={user} details={<p>Designer</p>}>Example Person</PersonLink>);
  expect(html).toContain("<button");
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).not.toContain('href="/example"');
});
