// Stand-in picture for a cover that has not been generated yet: a small drawn scene per category, in the category's
// own colours. Original art, no external assets. Served by src/app/covers/[...key]/route.ts, so the same markup works
// for events, places, communities, outings and cities. The drawing sits in the middle 56 units, so square and wide
// crops both show all of it.
import { hash32, type CoverCategory } from "./covers";

const heart = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 9S-11 2.500-11-4.800C-11-8.400-8.200-11-5-11c2.300 0 4.100 1.200 5 3 .9-1.800 2.700-3 5-3 3.200 0 6 2.600 6 6.200C11 2.500 0 9 0 9z" fill="${fill}"/>`;
const spark = (x: number, y: number, s: number, fill = "#fde047") =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-9l2.500 6.500L9 0 2.500 2.500 0 9l-2.500-6.500L-9 0l6.500-2.500z" fill="${fill}"/>`;
const person = (x: number, y: number, skin: string, hair: string, top: string) =>
  `<g transform="translate(${x} ${y})"><path d="M-13 26c0-12 5-18 13-18s13 6 13 18z" fill="${top}"/><circle r="9" fill="${skin}"/><path d="M-9-1c-1-13 19-13 18 0-4-2-6-4-7-6-3 4-7 5-11 6z" fill="${hair}"/></g>`;
const note = (x: number, y: number, s: number, fill: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><path d="M-5-14L9-18v22h-3v-15L-2-9V9h-3z"/><ellipse cx="-7" cy="9" rx="5.500" ry="4.300"/><ellipse cx="4" cy="5" rx="5.500" ry="4.300"/></g>`;

const OUTING_PATH =
  '<circle cx="104" cy="22" r="9" fill="#fde047"/><path d="M0 78q36-30 78-12t82 2v22H0z" fill="#000" opacity=".16"/><path d="M96 74q16-4 14-14t-4-12" stroke="#fff" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round" fill="none"/><path d="M106 44S94 32 94 24a12 12 0 0 1 24 0c0 8-12 20-12 20z" fill="#fff"/><circle cx="106" cy="24" r="4.500" fill="#e11d48"/>';

/** Drawings are centred on 80,45. */
const MOTIFS: Record<CoverCategory, string> = {
  concerts:
    '<path d="M54 12L38 72h22zM106 12l16 60h-22zM80 8L66 72h28z" fill="#fde047" opacity=".28"/>' +
    note(80, 42, 1.25, "#fff") +
    '<path d="M50 72a6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0v18H50z" fill="#1f1235"/>' +
    '<path d="M56 68l-4-10M74 68l3-11M98 68l4-10" stroke="#1f1235" stroke-width="3" stroke-linecap="round"/>',
  nightlife:
    '<path d="M80 34L50 78h22zM80 34l30 44H88z" fill="#fde047" opacity=".25"/><path d="M80 0v16" stroke="#fff" stroke-width="1.500"/><circle cx="80" cy="33" r="18" fill="#f5d0fe"/><path d="M62 33h36M80 15v36M66 22q14 7 28 0M66 44q14-7 28 0M72 17q-8 16 0 32M88 17q8 16 0 32" stroke="#a21caf" stroke-width="1.300" fill="none"/>' +
    spark(106, 22, 0.7) + spark(54, 54, 0.55, "#67e8f9") + spark(104, 60, 0.5, "#fff"),
  clubs:
    '<rect x="50" y="46" width="60" height="26" rx="4" fill="#1e1b4b"/><circle cx="65" cy="59" r="9" fill="#a5b4fc"/><circle cx="65" cy="59" r="3" fill="#1e1b4b"/><circle cx="95" cy="59" r="9" fill="#f0abfc"/><circle cx="95" cy="59" r="3" fill="#1e1b4b"/><path d="M78 52v14M82 52v14" stroke="#fff" stroke-width="1.600"/>' +
    '<path d="M62 40V28M69 40V18M76 40V30M83 40V14M90 40V26M97 40V20" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>',
  bars:
    '<path d="M54 22h34L73 42v22h9v4H60v-4h9V42z" fill="#fff"/><path d="M60 26h22L71 40z" fill="#fb923c"/><circle cx="82" cy="20" r="6" fill="#a3e635"/><path d="M92 36h18l-2 32H94z" fill="#fef3c7"/><path d="M92.700 44h16.600l-1.500 22H94.300z" fill="#f59e0b"/><path d="M110 42q9 0 7 9t-9 9" stroke="#fef3c7" stroke-width="3" fill="none"/>',
  comedy:
    '<circle cx="80" cy="44" r="32" fill="#fef3c7" opacity=".25"/><circle cx="80" cy="34" r="13" fill="#e2e8f0"/><path d="M69 28h22M67.500 34h25M69 40h22M75 22v24M85 22v24" stroke="#64748b" stroke-width="1.300"/><rect x="74" y="46" width="12" height="6" rx="2" fill="#facc15"/><path d="M76 52h8l-1.500 24h-5z" fill="#1e293b"/><path d="M50 32q6 6 12 0M98 32q6 6 12 0" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>',
  theatre:
    '<path d="M48 8h64v70H48z" fill="#7f1d1d"/><path d="M48 8h18q2 42-14 70h-4zM112 8H94q-2 42 14 70h4z" fill="#ef4444"/><path d="M48 8h64v8q-8 8-16 0-8 8-16 0-8 8-16 0-8 8-16 0z" fill="#facc15"/><path d="M62 36q10 5 18 0 0 20-9 22-9-2-9-22z" fill="#fff"/><path d="M80 40q9 5 18 0 0 20-9 22-9-2-9-22z" fill="#fde68a"/><path d="M67 43h2M73 43h2M67 50q4 4 8 0M85 47h2M91 47h2M85 56q4-4 8 0" stroke="#1f2937" stroke-width="1.600" stroke-linecap="round" fill="none"/>',
  festivals:
    '<path d="M40 14q40 18 80 0" stroke="#fff" stroke-width="1.200" fill="none"/><path d="M48 17l8 2-5 8zM63 21l8 1-4 8zM79 22h8l-4 8zM95 20l8-2-2 9z" fill="#fde047"/><path d="M80 32L50 56h60z" fill="#fff"/><path d="M80 32l-10 24h20z" fill="#fb7185"/><path d="M54 56h52v18H54z" fill="#fef3c7"/><path d="M70 56h20v18H70z" fill="#e11d48"/><path d="M80 32V24l9 3-9 3" fill="#22d3ee"/>',
  "food-drink":
    '<circle cx="80" cy="46" r="27" fill="#fff"/><circle cx="80" cy="46" r="20" fill="#fed7aa"/><path d="M66 48q0-15 14-15t14 15z" fill="#dc2626"/><path d="M63 49h34" stroke="#92400e" stroke-width="4" stroke-linecap="round"/><path d="M45 24v10q0 4 3.500 4v30M48.500 24v13M52 24v10q0 4-3.500 4M115 68V24q-8 4-7 21h7" stroke="#fff" stroke-width="2.600" stroke-linecap="round" fill="none"/>',
  restaurants:
    '<path d="M50 64h60v5H50z" fill="#fef3c7"/><path d="M54 62a26 26 0 0 1 52 0z" fill="#fff"/><circle cx="80" cy="33" r="4" fill="#fde047"/><path d="M62 56q4-12 13-14" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M64 24q-4-5 0-9M80 22q-4-5 0-9M96 24q-4-5 0-9" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".8"/>',
  cafes:
    '<path d="M56 36h42v16a18 18 0 0 1-18 18h-6a18 18 0 0 1-18-18z" fill="#fff"/><path d="M98 40q13-1 12 9t-14 10" stroke="#fff" stroke-width="4" fill="none"/><ellipse cx="77" cy="38" rx="17" ry="3.500" fill="#7c2d12"/><path d="M48 74h58" stroke="#fef3c7" stroke-width="4" stroke-linecap="round"/><path d="M68 28q-5-6 0-12M78 28q-5-6 0-12M88 28q-5-6 0-12" stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none" opacity=".8"/>' + heart(77, 54, 0.7, "#fb923c"),
  art:
    '<path d="M60 78l20-60 20 60M80 60v18" stroke="#fde68a" stroke-width="3" fill="none"/><rect x="52" y="20" width="56" height="40" rx="2" fill="#fff"/><path d="M55 23h50v34H55z" fill="#bae6fd"/><path d="M55 57l15-18 11 12 8-8 16 14z" fill="#16a34a"/><circle cx="94" cy="32" r="5" fill="#facc15"/><path d="M108 70l8-18" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M106 75l4-6 3 2z" fill="#fb7185"/>',
  museums:
    '<path d="M80 14l32 16H48z" fill="#fff"/><circle cx="80" cy="24" r="3.500" fill="#f59e0b"/><path d="M50 32h60v5H50zM48 68h64v6H48z" fill="#fde68a"/><path d="M54 37h8v31h-8zM69 37h8v31h-8zM84 37h8v31h-8zM99 37h8v31h-8z" fill="#fff"/>',
  film:
    '<rect x="50" y="36" width="60" height="38" rx="4" fill="#0f172a"/><g transform="rotate(-9 50 34)"><rect x="50" y="24" width="60" height="10" rx="2" fill="#fff"/><path d="M58 24h9l-6 10h-9zM76 24h9l-6 10h-9zM94 24h9l-6 10h-9z" fill="#0f172a"/></g><path d="M74 47l16 8-16 9z" fill="#facc15"/>',
  sports:
    '<circle cx="80" cy="44" r="25" fill="#fff"/><path d="M80 33l10 7-4 12H74l-4-12z" fill="#14532d"/><path d="M80 33V19M90 40l13-4M86 52l7 12M74 52l-7 12M70 40l-13-4" stroke="#14532d" stroke-width="2.600"/><path d="M38 28h12M34 40h12M38 56h12" stroke="#fde047" stroke-width="3.500" stroke-linecap="round"/>',
  workshops:
    '<path d="M50 70q15-7 30 0 15-7 30 0V36q-15-7-30 0-15-7-30 0z" fill="#fff"/><path d="M80 36v34" stroke="#cbd5e1" stroke-width="2"/><path d="M56 44q9-3 18 0M56 51q9-3 18 0M86 44q9-3 18 0M86 51q9-3 12 0" stroke="#94a3b8" stroke-width="1.800" fill="none"/><path d="M98 12l7 5-16 26-8 4 1-9z" fill="#facc15"/><path d="M98 12l7 5 2-4-5-4z" fill="#fb7185"/>' + spark(62, 22, 0.8, "#fff"),
  family:
    '<path d="M62 62q-6-8-2-16" stroke="#fff" stroke-width="1.200" fill="none"/><path d="M98 62q5-8 2-18" stroke="#fff" stroke-width="1.200" fill="none"/><ellipse cx="60" cy="32" rx="11" ry="13" fill="#fb7185"/><ellipse cx="80" cy="23" rx="11" ry="13" fill="#fde047"/><ellipse cx="100" cy="31" rx="11" ry="13" fill="#38bdf8"/><path d="M60 45l10 22M80 36v31M100 44L90 67" stroke="#fff" stroke-width="1.300"/><path d="M66 64h28l-4 13H70z" fill="#fff"/><path d="M68 70h24" stroke="#a78bfa" stroke-width="3"/>',
  tech:
    '<rect x="50" y="20" width="60" height="42" rx="5" fill="#fff"/><rect x="54" y="24" width="52" height="34" rx="2" fill="#0f172a"/><path d="M68 33l-7 8 7 8M92 33l7 8-7 8M84 30l-8 22" stroke="#5eead4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M44 64h72l-5 8H49z" fill="#cbd5e1"/>',
  coworking:
    '<path d="M46 62h68v5H46z" fill="#fef3c7"/><path d="M52 67v10M108 67v10" stroke="#fef3c7" stroke-width="3"/><rect x="62" y="36" width="36" height="24" rx="3" fill="#fff"/><path d="M66 40h28v16H66z" fill="#0ea5e9"/><path d="M58 60h44v3H58z" fill="#cbd5e1"/><path d="M106 60V50h6v10z" fill="#f97316"/><path d="M80 0v12M68 22a12 12 0 0 1 24 0z" stroke="#fde047" stroke-width="1.500" fill="#fde047"/>',
  community:
    person(58, 42, "#c68642", "#1c1917", "#fde047") + person(102, 42, "#fcd5b0", "#7c2d12", "#34d399") + person(80, 36, "#8d5524", "#292524", "#fff"),
  lgbtq:
    '<path d="M44 70a36 36 0 0 1 72 0" stroke="#ef4444" stroke-width="6" fill="none"/><path d="M50 70a30 30 0 0 1 60 0" stroke="#fb923c" stroke-width="6" fill="none"/><path d="M56 70a24 24 0 0 1 48 0" stroke="#fde047" stroke-width="6" fill="none"/><path d="M62 70a18 18 0 0 1 36 0" stroke="#4ade80" stroke-width="6" fill="none"/><path d="M68 70a12 12 0 0 1 24 0" stroke="#38bdf8" stroke-width="6" fill="none"/><path d="M38 72a9 9 0 0 1 17-5 8 8 0 0 1 11 9H40zM122 72a9 9 0 0 0-17-5 8 8 0 0 0-11 9h26z" fill="#fff"/>',
  singles:
    heart(70, 42, 1.9, "#fff") + heart(96, 54, 1.2, "#fda4af") + spark(102, 26, 0.8) + spark(52, 66, 0.5, "#fff"),
  dating:
    '<path d="M52 40h24l-9 14v16h6v3H55v-3h6V54zM84 40h24l-9 14v16h6v3H87v-3h6V54z" fill="#fff"/><path d="M56 43h16l-8 10zM88 43h16l-8 10z" fill="#e11d48"/>' + heart(80, 26, 1.1, "#fda4af") + spark(104, 22, 0.6),
  parks:
    '<circle cx="108" cy="22" r="9" fill="#fde047"/><path d="M34 78q46-24 92 0z" fill="#bbf7d0"/><path d="M62 40v32" stroke="#78350f" stroke-width="5"/><circle cx="62" cy="34" r="17" fill="#86efac"/><circle cx="54" cy="42" r="10" fill="#4ade80"/><path d="M96 34L82 64h28z" fill="#166534"/><path d="M96 24L85 46h22z" fill="#15803d"/><path d="M96 62v12" stroke="#78350f" stroke-width="4"/>',
  markets:
    '<path d="M54 40h52v36H54z" fill="#fff"/><path d="M50 22h60l5 16H45z" fill="#fff"/><path d="M62 22h12l-2 16H57zM86 22h12l5 16H88z" fill="#ef4444"/><path d="M45 38h14a7 7 0 0 1-14 0zM73 38h14a7 7 0 0 1-14 0zM101 38h14a7 7 0 0 1-14 0z" fill="#fff"/><path d="M59 38h14a7 7 0 0 1-14 0zM87 38h14a7 7 0 0 1-14 0z" fill="#ef4444"/><path d="M54 60h52v6H54z" fill="#92400e"/><circle cx="63" cy="56" r="4.500" fill="#f97316"/><circle cx="72" cy="56" r="4.500" fill="#84cc16"/><circle cx="81" cy="56" r="4.500" fill="#facc15"/><circle cx="90" cy="56" r="4.500" fill="#e11d48"/><circle cx="98" cy="56" r="4" fill="#a855f7"/>',
  outings:
    OUTING_PATH +
    person(58, 38, "#fcd5b0", "#7c2d12", "#fff") + person(78, 46, "#8d5524", "#1c1917", "#fde047"),
  city:
    '<circle cx="102" cy="24" r="10" fill="#fef3c7"/><path d="M36 78V50h14V38h14v40zM96 78V42h14v12h14v24z" fill="#fff" opacity=".45"/><path d="M62 78V30l12-10 12 10v48z" fill="#fff"/><path d="M84 78V46h18v32z" fill="#fde68a"/><path d="M68 36h4v5h-4zM76 36h4v5h-4zM68 47h4v5h-4zM76 47h4v5h-4zM68 58h4v5h-4zM76 58h4v5h-4zM89 52h3v5h-3zM95 52h3v5h-3zM89 63h3v5h-3zM95 63h3v5h-3z" fill="#4f46e5"/>',
};

/** Event stand-ins never show people: an event without its own picture gets an object-only scene. */
const ART: Partial<Record<CoverCategory, string>> = {
  community:
    '<path d="M40 30q40 14 80 0" stroke="#fff" stroke-width="1.200" fill="none"/>' + spark(52, 34, 0.45, "#fde047") + spark(80, 38, 0.45, "#fff") + spark(108, 34, 0.45, "#fde047") +
    '<path d="M42 62h76v5H42z" fill="#fef3c7"/><path d="M48 67v12M112 67v12" stroke="#fef3c7" stroke-width="3"/><path d="M56 48h12l-2 14h-8zM92 48h12l-2 14h-8z" fill="#fff"/><path d="M68 52q5 0 4 5t-5 4M104 52q5 0 4 5t-5 4" stroke="#fff" stroke-width="2" fill="none"/><path d="M74 50h12v12H74z" fill="#fb7185"/><path d="M74 54h12" stroke="#fff" stroke-width="1.500"/>',
  outings: OUTING_PATH,
};

/** Gradient pairs per category. Both stops keep white text at 4.5:1, for titles that sit on a cover. */
const VIOLET = [["#5b21b6", "#a21caf"], ["#4c1d95", "#6d28d9"], ["#3730a3", "#7e22ce"]];
const RED = [["#9f1239", "#e11d48"], ["#831843", "#be185d"], ["#7c2d12", "#c2410c"]];
const ORANGE = [["#9a3412", "#c2410c"], ["#92400e", "#b45309"], ["#881337", "#be123c"]];
const GREEN = [["#14532d", "#15803d"], ["#115e59", "#0f766e"], ["#164e63", "#0e7490"]];
const BLUE = [["#1e40af", "#0866ff"], ["#075985", "#0369a1"], ["#3730a3", "#4f46e5"]];
const PINK = [["#9d174d", "#db2777"], ["#9f1239", "#e11d48"], ["#6b21a8", "#a21caf"]];
const COLOURS: Record<CoverCategory, string[][]> = {
  concerts: RED, nightlife: VIOLET, clubs: VIOLET, bars: ORANGE, comedy: BLUE, theatre: VIOLET, festivals: PINK,
  "food-drink": ORANGE, restaurants: RED, cafes: ORANGE, art: VIOLET, museums: BLUE, film: BLUE, sports: GREEN,
  workshops: BLUE, family: BLUE, tech: GREEN, coworking: GREEN, community: BLUE, lgbtq: VIOLET, singles: PINK,
  dating: PINK, parks: GREEN, markets: GREEN, outings: BLUE, city: BLUE,
};

/** Background shapes at the edges, different per item, so two covers of one category do not look identical. */
function backdrop(n: number, wide: boolean): string {
  const side = n % 2 ? 1 : -1;
  const x = (dx: number) => 80 + side * dx;
  const shapes = [
    `<circle cx="${x(62)}" cy="14" r="30" fill="#fff" opacity=".08"/><circle cx="${x(-66)}" cy="80" r="34" fill="#fff" opacity=".07"/>`,
    `<path d="M0 70q40-22 80-6t80-8v34H0z" fill="#fff" opacity=".09"/><circle cx="${x(58)}" cy="16" r="18" fill="#fff" opacity=".08"/>`,
    `<path d="M${x(80)} 0L${x(20)} 0L${x(80)} 64z" fill="#fff" opacity=".07"/><path d="M${x(-80)} 90h${side * 50}L${x(-80)} 38z" fill="#fff" opacity=".08"/>`,
    `<circle cx="80" cy="45" r="44" fill="#fff" opacity=".06"/><circle cx="80" cy="45" r="62" fill="#fff" opacity=".05"/>`,
  ][(n >>> 3) % 4];
  const dots = ["#fde047", "#67e8f9", "#f9a8d4", "#86efac", "#fff", "#fdba74"]
    .map((c, i) => `<circle cx="${i % 2 ? 8 + ((n >>> (i + 5)) % 28) : 124 + ((n >>> (i + 5)) % 28)}" cy="${12 + ((n >>> (i + 11)) % 5) * 5 + Math.floor(i / 2) * 18}" r="${1.4 + (i % 3) * 0.5}" fill="${c}" opacity=".85"/>`)
    .join("");
  // Wide banners: the soft shapes stretch over the whole width and the dots move out to both ends.
  if (wide) return `<g transform="translate(-120) scale(2.5 1)">${shapes}</g><g transform="translate(-70)">${dots}</g><g transform="translate(70)">${dots}</g>`;
  return shapes + dots;
}

/** @param key "<category>/<slot>" or "city/<slug>/<slot>"
 *  @param wide banner shape (40:9): the scene stays whole in a low, wide frame */
export function fallbackCover(key: string, wide = false, art = false): string {
  const named = key.split("/")[0] as CoverCategory;
  const category = MOTIFS[named] ? named : "city";
  const n = hash32(key);
  const pairs = COLOURS[category];
  const [from, to] = pairs[n % pairs.length];
  const [x, width] = wide ? [-120, 400] : [0, 160];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} 0 ${width} 90" width="${width * 4}" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
    `<rect x="${x}" width="${width}" height="90" fill="url(#g)"/>${backdrop(n, wide)}${(art && ART[category]) || MOTIFS[category]}</svg>`
  );
}

/** For tests: every colour a title may sit on. */
export const COVER_COLOURS = Object.values(COLOURS).flat(2);
