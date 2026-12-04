"use client";
// Listing, event and venue images. Known import hosts (configured in next.config images.remotePatterns) go through the
// Next image optimizer for card-sized AVIF/WebP; any other host is served as-is (unoptimized) so Render's small CPU
// is never spent on unknown origins. Always lazy unless `preload` (the LCP image).
import Image from "next/image";

export const OPTIMIZED_IMAGE_HOSTS = ["api.hel.fi", "tapahtumasyotto.espoo.fi", "ilmonet.fi", "www.helsinginkaupunginmuseo.fi", "assets-eur.mkt.dynamics.com"];

function optimizable(src: string) {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMIZED_IMAGE_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

type Props = { src: string; sizes: string; className?: string; preload?: boolean } & ({ fill: true; width?: never; height?: never } | { fill?: false; width: number; height: number });

export function RemoteImg({ src, sizes, className, preload, ...dims }: Props) {
  return (
    <Image
      src={src}
      alt=""
      className={className}
      sizes={sizes}
      {...dims}
      unoptimized={!optimizable(src)}
      preload={preload}
      loading={preload ? undefined : "lazy"}
      fetchPriority={preload ? "high" : undefined}
      referrerPolicy="no-referrer"
      onError={(ev) => {
        ev.currentTarget.style.visibility = "hidden";
      }}
    />
  );
}
