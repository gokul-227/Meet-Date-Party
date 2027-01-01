import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand-colors";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Meet-Date-Party",
    short_name: "MeetDateParty",
    description: "Discover events, nightlife, venues, communities, creators and people to go out with.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: BRAND.fill,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
