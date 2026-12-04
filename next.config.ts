import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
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
    remotePatterns: ["api.hel.fi", "tapahtumasyotto.espoo.fi", "ilmonet.fi", "www.helsinginkaupunginmuseo.fi", "assets-eur.mkt.dynamics.com"].map(
      (hostname) => ({ protocol: "https" as const, hostname }),
    ),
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
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; media-src 'self' blob:; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,
          },
        ],
      },
    ];
  },
};
export default config;
