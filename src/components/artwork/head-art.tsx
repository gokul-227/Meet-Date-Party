// The photo behind a page head (public/photos/head-*.avif, CC0, sources in docs/design/IMAGE-SOURCES.md).
// The parent header picks up the photo layout through `:has(> .head-art)` in app/look.css. Decorative: the heading says it all.

export const HEAD_ART = ["events", "night", "people", "places", "dating", "city", "plans", "ideas", "party", "safety", "help", "docs"] as const;
export type HeadArtName = (typeof HEAD_ART)[number];

export function HeadArt({ name, priority }: { name: HeadArtName; /** Above the fold on the page's first paint. */ priority?: boolean }) {
  const src = (w: number) => `/photos/head-${name}-${w}.avif`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized AVIF, nothing left to optimise
    <img className="head-art" src={src(1280)} srcSet={`${src(640)} 640w, ${src(1280)} 1280w`} sizes="(max-width: 760px) 100vw, 1100px" alt="" aria-hidden="true" width={1280} height={720} decoding="async" loading={priority ? "eager" : "lazy"} />
  );
}
