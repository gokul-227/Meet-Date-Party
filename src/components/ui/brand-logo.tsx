/* eslint-disable @next/next/no-img-element -- two 2 KB static files swapped by CSS; next/image would add a request per theme */
// The Meet-Date-Party logo (the owner's artwork, cut out of public/brand). Light theme shows the light file,
// dark theme the night file; both are tiny (about 2 KB each) so the switch needs no script and never flashes.
// Decorative by default: the link around it carries the name.
export function BrandLogo({ size = 40, className = "" }: { size?: number; className?: string }) {
  const small = size <= 40 ? 40 : 80;
  const files = (theme: "light" | "dark") =>
    small === 40
      ? { src: `/brand/logo-${theme}-40.webp`, srcSet: `/brand/logo-${theme}-40.webp 1x, /brand/logo-${theme}-80.webp 2x` }
      : { src: `/brand/logo-${theme}-80.webp`, srcSet: `/brand/logo-${theme}-80.webp 1x, /brand/logo-${theme}-192.webp 2x` };
  return (
    <span className={("brand-logo " + className).trim()} style={{ width: size, height: size }} aria-hidden="true">
      <img className="brand-logo__light" {...files("light")} width={size} height={size} alt="" decoding="async" />
      <img className="brand-logo__dark" {...files("dark")} width={size} height={size} alt="" decoding="async" />
    </span>
  );
}
