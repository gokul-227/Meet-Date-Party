// The landing page's "Before you join" answers. The page renders them and the FAQPage JSON-LD reads the same text,
// so the markup always matches what visitors see. `link` is shown inside the answer at the `{link}` marker.
export const LANDING_FAQ = [
  { q: "What does it cost?", a: "All plans are free during launch. {link}", link: { href: "/pricing", label: "Compare plans" } },
  { q: "Can I browse without an account?", a: "Yes. Explore events and communities first. Sign in to save events or join a group." },
  { q: "Who can join?", a: "You must be 18 or older. Read our {link} before meeting in person.", link: { href: "/safety", label: "safety guide" } },
] as const satisfies readonly { q: string; a: string; link?: { href: string; label: string } }[];

/** The answer as plain text, link label in place. */
export const faqText = (f: (typeof LANDING_FAQ)[number]) => f.a.replace("{link}", "link" in f ? f.link.label : "");

export function landingFaqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LANDING_FAQ.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: faqText(f) },
    })),
  };
}
