import type { Metadata } from "next";
import { siteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import "./globals.css";
import "./states.css";
import "./social.css";
import "./dating.css";
import "./discovery-shell.css";
import "./discovery-events.css";
import "./discovery-social.css";
import "./discovery-admin.css";
import "./discovery-data.css";
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Meet-Date-Party — Discover places, events, people and experiences", template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en", url: "/", title: SITE_NAME, description: SITE_DESCRIPTION },
  twitter: { card: "summary", title: SITE_NAME, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
