import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { actionWords, Empty, emptyArtFor, Head, Kpi } from "@/components/admin/kit";

describe("staff console colour layer", () => {
  it("gives each module head its own colour and icon; only overviews carry the large band with art", () => {
    const html = renderToStaticMarkup(<Head title="People" />);
    expect(html).toContain("adm-head");
    expect(html).toContain("adm-accent-green");
    expect(html).toContain("adm-head--compact");
    expect(html).not.toContain("adm-head__art");
    const band = renderToStaticMarkup(<Head banner title="Overview" />);
    expect(band).toMatch(/adm-head__art" aria-hidden="true"/);
    expect(band).not.toContain("adm-head--compact");
    expect(renderToStaticMarkup(<Head title="Blocks" />)).toContain("adm-accent-purple");
  });
  it("colours KPI tiles by what they count unless told otherwise", () => {
    expect(renderToStaticMarkup(<Kpi label="Open reports" value={3} />)).toContain("adm-accent-red");
    expect(renderToStaticMarkup(<Kpi label="Registered accounts" value={3} />)).toContain("adm-accent-green");
    expect(renderToStaticMarkup(<Kpi label="Upcoming public events" value={3} />)).toContain("adm-accent-pink");
    expect(renderToStaticMarkup(<Kpi label="Posts" value={3} accent="orange" />)).toContain("adm-accent-orange");
  });
  it("shows the shared drawing that matches the empty list", () => {
    expect(emptyArtFor("No matching rows")).toBe("search");
    expect(emptyArtFor("No open reports")).toBe("bell");
    expect(emptyArtFor("No events waiting")).toBe("calendar");
    expect(emptyArtFor("No blocks.")).toBe("people");
    expect(emptyArtFor("No refunds")).toBe("money");
    expect(emptyArtFor("No dating reports")).toBe("heart");
    expect(renderToStaticMarkup(<Empty title="No support tickets" />)).not.toContain("ui-empty__icon");
  });
  it("reads past-tense audit codes as plain events", () => {
    expect(actionWords("admin.dating.verification.verified")).toBe("Dating verification approved");
    expect(actionWords("admin.dating.photo.rejected")).toBe("Dating photo rejected");
  });
  it("uses only token colours in the new layer", () => {
    const css = readFileSync("src/app/admin-console.css", "utf8");
    const layer = css.slice(css.indexOf("Visual layer v5"));
    expect(layer).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(layer).toContain("prefers-reduced-motion");
  });
});

describe("empty state drawings from the list they belong to", () => {
  it("uses the caption when the title is generic", () => {
    expect(emptyArtFor("No records yet Revenue by month")).toBe("money");
    expect(emptyArtFor("No charges recorded yet")).toBe("money");
    expect(emptyArtFor("Nothing recorded. Security events")).toBe("lock");
    expect(emptyArtFor("Nothing here Payouts")).toBe("money");
  });
});

import { ReviewPhoto } from "@/components/admin/dating-safety";
describe("dating photo review", () => {
  it("explains a photo whose file cannot load", () => {
    const html = renderToStaticMarkup(<ReviewPhoto src="/x" name="Taylor" failed />);
    expect(html).toContain('aria-label="Photo added by Taylor could not be loaded"');
    expect(html).toContain("Approve returns once it shows");
    expect(renderToStaticMarkup(<ReviewPhoto src="/x" name="Taylor" />)).toContain('alt="Photo added by Taylor"');
  });
});
