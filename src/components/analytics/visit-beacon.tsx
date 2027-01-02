"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { trackVisit } from "@/lib/analytics/client";

/**
 * One anonymous landing_viewed per tab session (page kind and referrer kind only: no address, no id, no
 * cookie), first-touch campaign labels, and feature_used once per member screen per tab session (only
 * after /api/me says someone is signed in). Renders nothing. Off under DNT / GPC.
 */
export function VisitBeacon() {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    void trackVisit(pathname, document.referrer, location.host);
  }, [pathname]);
  return null;
}
