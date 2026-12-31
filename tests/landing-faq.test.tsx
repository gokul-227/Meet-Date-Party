import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { faqText, LANDING_FAQ, landingFaqJsonLd } from "@/lib/landing-faq";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/",
}));

const { default: Landing } = await import("@/components/landing");

const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;|&#39;/g, "'");

it("marks up exactly the questions and answers the landing shows", () => {
  const html = renderToStaticMarkup(<Landing oauthProviders={[]} />);
  const faq = html.match(/<section[^>]*aria-labelledby="questions"[^>]*>(.*?)<\/section>/s)?.[1] ?? "";
  const details = [...faq.matchAll(/<details>(.*?)<\/details>/g)].map((m) => m[1]);
  expect(details).toHaveLength(LANDING_FAQ.length);
  const ld = landingFaqJsonLd();
  expect(ld["@type"]).toBe("FAQPage");
  LANDING_FAQ.forEach((f, i) => {
    expect(text(details[i])).toBe(f.q + faqText(f));
    expect(ld.mainEntity[i]).toEqual({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: faqText(f) } });
  });
  expect(html).toContain('href="/pricing"');
  expect(html).toContain('href="/safety"');
});
