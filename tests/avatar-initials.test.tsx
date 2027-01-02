import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Avatar } from "@/components/ui/avatar";

it("draws decorative initials with CSS so the surrounding button's name is its whole text", () => {
  const html = renderToStaticMarkup(
    <button aria-label="Account menu">
      <Avatar user={{ name: "Vera Tester" }} />
    </button>,
  );
  expect(html).toContain('data-initials="VT"');
  expect(html.replace(/<[^>]+>/g, "")).toBe("");
});

it("keeps the initials as text when the avatar stands alone with its own name", () => {
  const html = renderToStaticMarkup(<Avatar user={{ name: "Vera Tester" }} labelled />);
  expect(html).toContain('aria-label="Vera Tester"');
  expect(html).not.toContain("data-initials");
  expect(html.replace(/<[^>]+>/g, "")).toBe("VT");
});
