import Link from "next/link";
import type { Metadata } from "next";
import { PublicBar } from "@/components/public-bar";
import { ThemeToggle } from "@/components/ui/theme";
import { PricingView } from "@/components/pricing/pricing-view";
import { LEGAL_LINKS } from "@/lib/legal";
import { PLANS, PRICING_CONTACT_EMAIL, PRICING_FAQ } from "@/lib/plans";
import { absUrl, breadcrumbJsonLd, jsonLd, SITE_NAME } from "@/lib/seo";
import { viewer } from "@/lib/security";

export const dynamic = "force-dynamic";

const title = "Pricing & plans (free during launch)";
const description =
  "Compare Meet-Date-Party plans: Free, Plus, Pro, Max, Ultra and Business in EUR. Every paid plan is free during launch — we'll tell you before any charge.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pricing" },
  openGraph: {
    title,
    description,
    url: "/pricing",
    type: "website",
    siteName: SITE_NAME,
    images: [{ url: "/og/site", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og/site"],
  },
};

export default async function PricingPage() {
  const user = await viewer().catch(() => null);
  const url = absUrl("/pricing");
  const offers = PLANS.map((plan) => {
    if (plan.contactOnly) {
      return {
        "@type": "Offer",
        name: `Meet-Date-Party ${plan.name}`,
        description: `${plan.tagline} Free during launch. Contact ${PRICING_CONTACT_EMAIL}.`,
        priceCurrency: "EUR",
        url: `mailto:${PRICING_CONTACT_EMAIL}`,
      };
    }
    // Nobody is charged during launch: publish what a visitor pays today.
    if (plan.launchFree) {
      return {
        "@type": "Offer",
        name: `Meet-Date-Party ${plan.name}`,
        description: `${plan.tagline} Free during launch.`,
        priceCurrency: "EUR",
        price: "0.00",
        url,
      };
    }
    return {
      "@type": "Offer",
      name: `Meet-Date-Party ${plan.name}`,
      description: plan.launchFree
        ? `${plan.tagline} Free during launch.`
        : plan.tagline,
      priceCurrency: "EUR",
      price: (plan.monthlyCents! / 100).toFixed(2),
      url,
      priceSpecification: [
        {
          "@type": "UnitPriceSpecification",
          price: (plan.monthlyCents! / 100).toFixed(2),
          priceCurrency: "EUR",
          unitText: "MONTH",
        },
        ...(plan.yearlyCents !== null && plan.yearlyCents > 0
          ? [
              {
                "@type": "UnitPriceSpecification",
                price: (plan.yearlyCents / 100).toFixed(2),
                priceCurrency: "EUR",
                unitText: "YEAR",
              },
            ]
          : []),
      ],
    };
  });
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: SITE_NAME,
        description,
        url,
        offers,
      },
      {
        "@type": "FAQPage",
        mainEntity: PRICING_FAQ.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
      breadcrumbJsonLd([["Pricing", "/pricing"]]),
    ],
  };

  return (
    <div className="prc-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(ld) }}
      />
      <PublicBar signedIn={!!user} returnTo="/pricing" />
      <main id="main-content">
        <PricingView signedIn={!!user} />
      </main>
      <footer className="prc-foot">
        <div className="prc-foot__row">
          <Link href="/events">Events</Link>
          <Link href="/things-to-do">Things to do</Link>
          <Link href="/pricing">Pricing</Link>
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
          <span>© {new Date().getFullYear()} Meet-Date-Party</span>
          <ThemeToggle />
        </div>
      </footer>
    </div>
  );
}
