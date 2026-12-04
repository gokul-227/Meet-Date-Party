// robots.txt. The admin host gets "Disallow: /" from src/proxy.ts; this file serves the public host.
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const root = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin", "/api", "/dating", "/creator", "/home", "/feed", "/messages", "/notifications", "/subscriptions",
        "/bookmarks", "/settings", "/saved", "/chats", "/go-together", "/outings", "/groups", "/networking",
        "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/*/manage", "/*/edit", "/*/new",
      ],
    },
    sitemap: `${root}/sitemap.xml`,
  };
}
