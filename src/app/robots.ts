// robots.txt. The admin host (ADMIN_HOST) gets "Disallow: /" from src/proxy.ts; this file serves the public host.
import type { MetadataRoute } from "next";
import { absUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin", "/api/", "/dating", "/creator/", "/home", "/feed", "/explore", "/search", "/messages", "/notifications",
        "/subscriptions", "/bookmarks", "/settings", "/saved", "/chats", "/go-together", "/outings", "/groups", "/networking",
        "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/*/manage", "/*/edit", "/*/new",
        "/*/check-in",
      ],
    },
    sitemap: absUrl("/sitemap.xml"),
  };
}
