// robots.txt. The admin host (ADMIN_HOST) gets "Disallow: /" from src/proxy.ts; this file serves the public host.
import type { MetadataRoute } from "next";
import { BULK_CRAWLERS } from "@/lib/crawlers";
import { absUrl } from "@/lib/seo";

// Rendered per request so the Sitemap line uses the runtime APP_URL, not the build-time fallback (localhost).
export const dynamic = "force-dynamic";

// A shared outing link (/outings/<id>) stays fetchable so messengers can show its card; the page itself is noindex.
// The signed-out landing pages of Dating and Go Together are public ("$" = exactly this address); the rest is not.
const ALLOW = ["/", "/outings/", "/dating$", "/go-together$"];
const DISALLOW = [
  "/api/", "/dating", "/creator/", "/home", "/feed", "/explore", "/search", "/messages", "/notifications",
  "/subscriptions", "/bookmarks", "/settings", "/saved", "/chats", "/go-together", "/outings", "/groups", "/networking", "/invite", "/outings/new",
  "/login", "/register", "/verify-email", "/*/manage", "/*/edit", "/*/new",
  "/*/check-in",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ALLOW, disallow: DISALLOW },
      { userAgent: BULK_CRAWLERS, allow: ALLOW, disallow: [...DISALLOW, "/events/"] },
    ],
    sitemap: absUrl("/sitemap.xml"),
  };
}
