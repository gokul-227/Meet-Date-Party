// "From around the web" card: always labelled with the source, opens the original, never looks like a member post.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WebPostCard, webPostsPath, type WebPost } from "@/components/web-posts/web-posts";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/discover/web", useSearchParams: () => new URLSearchParams() }));

const post: WebPost = {
  id: "p1", title: "Street festival with live music", excerpt: "Bands all day.", author: "Example Writer", authorUrl: "https://example.social/@w",
  url: "https://example.org/story", language: "en", publishedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), topics: ["festivals"],
  source: { name: "Global Voices", homepage: "https://globalvoices.org", attribution: "Global Voices, CC BY 3.0, shortened", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" },
};

describe("web post card", () => {
  const html = renderToStaticMarkup(element(WebPostCard, { post, signedIn: false, city: "berlin", onHide: () => {} }));
  it("names the source, the author and the date, and credits the licence", () => {
    expect(html).toContain('<a href="https://globalvoices.org"');
    expect(html).toContain("Example Writer");
    expect(html).toContain("2 h ago");
    expect(html).toContain('href="https://creativecommons.org/licenses/by/3.0/"');
    expect(html).toContain("From");
  });
  it("opens the original in a new tab without passing our ranking on", () => {
    expect(html).toMatch(/<a href="https:\/\/example.org\/story" target="_blank" rel="noopener noreferrer nofollow ugc">/);
  });
  it("offers the member actions, with the outing form prefilled", () => {
    for (const label of ["Discuss", "Share with a community", "Go with someone", "Report", "Hide"]) expect(html).toContain(label);
    expect(html).toContain("/go-together/new?title=Street+festival+with+live+music&amp;city=berlin");
  });
  it("builds the list address", () => {
    expect(webPostsPath({ city: "berlin", topic: "concerts", limit: 4 })).toBe("web-posts?city=berlin&topic=concerts&limit=4");
  });
});

describe("short posts", () => {
  it("do not repeat their title as text", () => {
    const text = "Free open air concert by the river tonight, bring a blanket";
    const show = (excerpt: string) =>
      renderToStaticMarkup(element(WebPostCard, { post: { ...post, title: text, excerpt }, signedIn: false, onHide: () => {} }));
    expect(show(text + " and friends")).not.toContain("wp-excerpt");
    expect(show("The city opens its new stage with three bands.")).toContain("wp-excerpt");
    expect(show(text + " and come early, because the lawn fills up fast")).toContain("… and come early");
  });
});
