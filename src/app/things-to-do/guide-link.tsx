"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

// Keep the initial response unstreamed so invalid guides can still send HTTP redirects and 404s.
function Progress() {
  const { pending } = useLinkStatus();
  return pending ? <span role="status"> Loading…</span> : null;
}

export default function GuideLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <Progress />
    </Link>
  );
}
