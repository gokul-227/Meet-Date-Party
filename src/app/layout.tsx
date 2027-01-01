import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ViewTransition } from "react";
import { BRAND } from "@/lib/brand-colors";
import { VisitBeacon } from "@/components/analytics/visit-beacon";
import { siteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import "./globals.css";
import "./account-v3.css";
import "./states.css";
import "./social.css";
import "./discovery-shell.css";
import "./discovery-events.css";
import "./discovery-social.css";
import "./discovery-admin.css";
import "./discovery-data.css";
import "./admin-console.css";
import "@/components/ui/ui.css";
import "@/components/artwork/artwork.css";
import "./motion.css";
import "./look.css";
import { THEME_SCRIPT } from "@/components/ui/theme-script";
import { SiteBanner } from "@/components/site-banner";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { FocusClear } from "@/components/ui/focus-clear";
// Outfit (SIL Open Font License 1.1, src/app/fonts/outfit-OFL.txt): one variable latin file, self-hosted and preloaded;
// the fallback gets matched metrics so the swap does not shift the layout.
const outfit = localFont({
  src: "./fonts/outfit-latin.woff2",
  weight: "400 800",
  display: "swap",
  variable: "--font-outfit",
  adjustFontFallback: "Arial",
  preload: true,
});
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Meet-Date-Party: events, nightlife and people to go out with", template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en", url: "/", title: SITE_NAME, description: SITE_DESCRIPTION },
  twitter: { card: "summary", title: SITE_NAME, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND.fill },
    { media: "(prefers-color-scheme: dark)", color: BRAND.darkSurface },
  ],
};
// Local development never reports to the live site's analytics.
// Cloudflare Web Analytics: cookie-less, no personal data, so no consent banner is needed (see /privacy).
const CF_BEACON_TOKEN = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN || (process.env.NODE_ENV === "production" ? "4c450523160746f2bc19a3908b829099" : "");
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={outfit.variable} suppressHydrationWarning>
      <head>
        {/* Applies the saved light/dark choice before first paint (see components/ui/theme.tsx). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <SiteBanner />
        <FocusClear />
        {/* App-wide in-app confirm dialog (useConfirm) and toasts (useToast); see docs/design/INTERACTION_PATTERNS.md. */}
        <ToastProvider>
          <ConfirmProvider>
            {/* Page changes crossfade where the browser supports view transitions (motion.css; off with reduced motion). */}
            <ViewTransition>{children}</ViewTransition>
          </ConfirmProvider>
        </ToastProvider>
        <VisitBeacon />
        {CF_BEACON_TOKEN && (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN })}
          />
        )}
      </body>
    </html>
  );
}
