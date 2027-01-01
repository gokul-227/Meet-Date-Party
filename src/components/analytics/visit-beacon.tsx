"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { captureAttribution, featureFor, pageCategory, referrerType, trackOnce } from "@/lib/analytics/client";

/**
 * One anonymous landing_viewed per tab session (page kind and referrer kind only: no address, no id, no
 * cookie), first-touch campaign labels, and feature_used once per member screen per tab session (sent with
 * the session; ignored by the server when signed out). Renders nothing. Off under DNT / GPC.
 */
export function VisitBeacon() {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    captureAttribution();
    trackOnce("landing", "landing_viewed", { page: pageCategory(pathname), referrer: referrerType(document.referrer, location.host) });
    const feature = featureFor(pathname);
    if (feature) trackOnce(`feature.${feature}`, "feature_used", { feature }, true);
  }, [pathname]);
  return null;
}
