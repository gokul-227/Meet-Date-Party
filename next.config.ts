import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { EMBED_POLICY, sharedPagePolicy } from "./src/lib/csp";
// Sentry release = git SHA: GIT_SHA (Dockerfile build arg, exported as ENV in the build stage), else Render's
// RENDER_GIT_COMMIT. Inlined for the browser SDK as NEXT_PUBLIC_SENTRY_RELEASE; server/edge/dating/workers read it too.
const release = process.env.GIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.SOURCE_COMMIT || "";
const config: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_SENTRY_RELEASE: release },
  // Metadata (title, description, canonical) is resolved before streaming and rendered in <head> for every client,
  // not streamed into <body> (Next's default for non-bot user agents), so audits and all crawlers see it in <head>.
  htmlLimitedBots: /.*/,
  // next/image: only the import hosts actually present in the DB (SELECT DISTINCT host of Event/Venue.imageUrl) are
  // optimized; components/remote-img.tsx serves any other host unoptimized. Results are cached for a day.
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 86400,
    // Keep in step with OPTIMIZED_IMAGE_HOSTS in src/components/remote-img.tsx.
    remotePatterns: [
      "api.hel.fi", "tapahtumasyotto.espoo.fi", "ilmonet.fi", "www.helsinginkaupunginmuseo.fi", "assets-eur.mkt.dynamics.com",
      "upload.wikimedia.org", "seatgeek.com", "seatgeekimages.com", "crests.football-data.org", "cibul.s3.amazonaws.com", "img.openagenda.com",
    ].map(
      (hostname) => ({ protocol: "https" as const, hostname }),
    ),
  },
  // One search page (owner decision, wave 4): /search is a 308 to /discover/search; the query string is kept.
  async redirects() {
    return [
      { source: "/search", destination: "/discover/search", permanent: true },
      // Common guesses for the join page.
      { source: "/:path(signup|sign-up|join-free)", destination: "/register", permanent: true },
      { source: "/:path(signin|sign-in)", destination: "/login", permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // IndexNow key file (/<key>.txt), served by src/app/indexnow-key/[key]/route.ts from INDEXNOW_KEY.
        { source: "/:key([0-9a-f]{32}).txt", destination: "/indexnow-key/:key" },
        {
          source: "/api/dating/v1/:path*",
          destination: `http://127.0.0.1:${process.env.DATING_PORT || "3089"}/api/v1/:path*`,
        },
      ],
    };
  },
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // HTTPS only, every subdomain (Cloudflare terminates TLS for all of them).
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            // camera: door check-in scans ticket QR codes (components/discovery/ev-manage.tsx).
            value: "camera=(self), microphone=(), geolocation=(self)",
          },
          {
            key: "Content-Security-Policy",
            // Pages get theirs from src/proxy.ts (nonce policy, F078); this is the policy of edge-cached pages and the
            // default for everything the proxy leaves alone.
            value: sharedPagePolicy(process.env.NODE_ENV !== "production"),
          },
        ],
      },
      {
        // The "This week in <city>" widget (app/embed/[city]/route.ts) is made to be framed by other websites. Its
        // policy replaces the one above for this path only (the last matching rule wins): frame-ancestors * makes
        // browsers ignore X-Frame-Options, which is set to the same meaning for clarity.
        source: "/embed/:city",
        headers: [
          { key: "Content-Security-Policy", value: EMBED_POLICY },
          { key: "X-Frame-Options", value: "ALLOWALL" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // F064: the app icons in public/ (Next serves public files with max-age=0). Cloudflare caches them by extension.
        source: "/:icon(icon-192\\.png|icon-512\\.png|icon-maskable-512\\.png|apple-touch-icon\\.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" }],
      },
      {
        // The logo files in public/brand: cached like the app icons.
        source: "/brand/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" }],
      },
      {
        // The public status page (Uptime Kuma, proxied by src/proxy.ts on the admin host only) needs 'unsafe-eval'.
        // Later rules override earlier ones for the same header, so only that one document gets this policy.
        source: "/status/mdp",
        has: [{ type: "host", value: process.env.ADMIN_HOST || "admin.meet-date-party.com" }],
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'",
          },
        ],
      },
    ];
  },
};
// Browser events are tunnelled through our own origin (instrumentation-client tunnel + server serveTunnelIntegration).
// Source maps upload only when SENTRY_AUTH_TOKEN is set at build time (a BuildKit secret on the VM build, see
// docs/ops/SENTRY.md), and are deleted from the public bundle. SENTRY_ORG / SENTRY_PROJECT override the defaults.
export default withSentryConfig(config, {
  org: process.env.SENTRY_ORG || "meet-date-party",
  project: process.env.SENTRY_PROJECT || "meet-date-party",
  sentryUrl: "https://de.sentry.io/",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  release: { name: release || undefined, create: !!process.env.SENTRY_AUTH_TOKEN },
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
  telemetry: false,
});
