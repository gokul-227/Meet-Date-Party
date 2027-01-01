import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TitleBand } from "@/components/title-band/title-band";
import { Allowance } from "@/components/dating/membership";

vi.mock("@/components/title-band/title-band.css", () => ({}));
vi.mock("@/app/dating-membership.css", () => ({}));

describe("title band", () => {
  it("is one heading with its tone, a decorative photo and one action", () => {
    const html = renderToStaticMarkup(<TitleBand title="Notifications" tone="dusk" art="party" sub="2 new" action={<button>Mark all read</button>} />);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("tband--dusk");
    expect(html).toMatch(/tband__art" aria-hidden="true"/);
    expect(html).toContain("Mark all read");
  });
  it("draws no photo when none is given", () => {
    expect(renderToStaticMarkup(<TitleBand title="Settings" />)).not.toContain("tband__art");
  });
});

describe("membership tiles", () => {
  it("say what the service allows while plan limits are off", () => {
    const html = renderToStaticMarkup(<Allowance plan="free" limitsOn={false} />);
    expect(html).toContain("No limit");
    expect(html.match(/Included/g)).toHaveLength(2);
  });
  it("say what needs a plan once limits are on", () => {
    const html = renderToStaticMarkup(<Allowance plan="free" limitsOn />);
    expect(html).toContain("Paid plans");
    expect(html).toContain("Premium");
  });
});
