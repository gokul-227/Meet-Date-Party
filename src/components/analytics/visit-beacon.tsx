"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { captureAttribution, pageCategory, referrerType, trackOnce } from "@/lib/analytics/client";

/**
 * One anonymous landing_viewed per tab session (page kind and referrer kind only: no address, no id, no
 * cookie), first-touch campaign labels. Renders nothing. Off under DNT / GPC.
 */
export function VisitBeacon() {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    captureAttribution();
    trackOnce("landing", "landing_viewed", { page: pageCategory(pathname), referrer: referrerType(document.referrer, location.host) });
  }, [pathname]);
  return null;
}
