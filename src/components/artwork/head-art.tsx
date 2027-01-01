// Decorative drawing on the right of a page head (public/art/head-*.svg, original artwork, about 2 KB each).
// The parent header picks up the art layout through `:has(> .head-art)` in artwork.css; phones hide it.

export const HEAD_ART = ["events", "night", "people", "places", "dating", "city", "plans", "ideas", "party", "safety", "help", "docs"] as const;
export type HeadArtName = (typeof HEAD_ART)[number];

export function HeadArt({ name, priority }: { name: HeadArtName; /** Above the fold on the page's first paint. */ priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG, no optimisation to gain
    <img className="head-art" src={`/art/head-${name}.svg`} alt="" aria-hidden="true" width={320} height={200} decoding="async" loading={priority ? "eager" : "lazy"} />
  );
}
