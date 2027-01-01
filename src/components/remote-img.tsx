"use client";
// Listing, event and venue images. Known import hosts (configured in next.config images.remotePatterns) go through the
// Next image optimizer for card-sized AVIF/WebP; any other host is served as-is (unoptimized) so Render's small CPU
// is never spent on unknown origins. Always lazy unless `preload` (the LCP image).
import Image from "next/image";

// AI covers (/covers/…) are pre-sized 960x600 WebP and are served as-is. Every image gets a neutral blur
// placeholder; on error the image hides so the parent’s background shows.
export const OPTIMIZED_IMAGE_HOSTS = [
  "api.hel.fi", "tapahtumasyotto.espoo.fi", "ilmonet.fi", "www.helsinginkaupunginmuseo.fi", "assets-eur.mkt.dynamics.com",
  "upload.wikimedia.org", "seatgeek.com", "seatgeekimages.com", "crests.football-data.org", "cibul.s3.amazonaws.com", "img.openagenda.com",
];

/** Soft party gradient shown while any cover loads. A picture file knows no page colours: "currentColor" was black here. */
export const BRAND_BLUR =
  "data:image/svg+xml;base64," +
  (typeof btoa === "function" ? btoa : (s: string) => Buffer.from(s).toString("base64"))(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 10"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#f9b4cd"/><stop offset="1" stop-color="#bda6f0"/></linearGradient></defs><rect width="16" height="10" fill="url(#g)"/></svg>',
  );

function optimizable(src: string) {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMIZED_IMAGE_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

type Props = { src: string; sizes: string; className?: string; preload?: boolean; alt?: string } & ({ fill: true; width?: never; height?: never } | { fill?: false; width: number; height: number });

export function RemoteImg({ src, sizes, className, preload, alt, ...dims }: Props) {
  const tiny = !dims.fill && (dims.width ?? 0) < 48;
  // A stand-in photo must never pass for the real event or place: cards say so here, detail pages (which pass an alt
  // text) through CoverCredit. Thumbnails under 100px have no room; the page they open carries the label.
  const label = src.startsWith("/photos/") && !alt && (dims.fill || (dims.width ?? 0) >= 100);
  const img = (
    <Image
      src={src}
      alt={alt ?? ""}
      className={className}
      sizes={sizes}
      {...dims}
      unoptimized={!optimizable(src)}
      placeholder={tiny ? "empty" : "blur"}
      blurDataURL={tiny ? undefined : BRAND_BLUR}
      preload={preload}
      loading={preload ? undefined : "lazy"}
      fetchPriority={preload ? "high" : undefined}
      referrerPolicy="no-referrer"
      onError={(ev) => {
        ev.currentTarget.style.visibility = "hidden";
      }}
    />
  );
  if (!label) return img;
  return (
    <>
      {img}
      <span className="cover-credit cover-credit--card" aria-hidden="true">
        Symbol picture
      </span>
    </>
  );
}
