// Original SVG scenes for the public pages: people, topic tiles, generated city skylines and page heroes.
// Drawn for Meet-Date-Party. No external assets. Server- and client-safe (no hooks, no randomness).
import type { ReactNode } from "react";

type Hair = "short" | "long" | "bun" | "curly" | "none";
type PersonProps = {
  x: number;
  y: number;
  scale?: number;
  skin: string;
  hair: string;
  style?: Hair;
  top: string;
  beard?: boolean;
  glasses?: boolean;
};

/** Friendly bust, about 80 x 104 units, origin at the top left. */
function Person({ x, y, scale = 1, skin, hair, style = "short", top, beard, glasses }: PersonProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {style === "long" && <path d="M17 36C15 10 65 10 63 36l3 34q-26 12-52 0z" fill={hair} />}
      {style === "bun" && <circle cx="40" cy="7" r="9" fill={hair} />}
      {style === "curly" && (
        <g fill={hair}>
          <circle cx="22" cy="27" r="11" />
          <circle cx="31" cy="15" r="12" />
          <circle cx="48" cy="14" r="12" />
          <circle cx="58" cy="27" r="11" />
        </g>
      )}
      <path d="M2 104c0-23 15-34 38-34s38 11 38 34z" fill={top} />
      <path d="M31 56h18v15q-9 9-18 0z" fill={skin} />
      <path d="M31 62q9 7 18 0v4q-9 7-18 0z" fill="#000" opacity=".12" />
      <ellipse cx="40" cy="38" rx="19" ry="22" fill={skin} />
      {beard && <path d="M21 41c0 14 8 20 19 20s19-6 19-20c-3 6-9 7-19 7s-16-1-19-7z" fill={hair} />}
      {style !== "none" && (
        <path
          d={
            style === "long" || style === "bun"
              ? "M20 38c-3-30 43-30 40 0-4-9-11-14-18-16-6 7-14 11-22 16z"
              : "M20 35c-4-27 44-29 40 1-3-7-6-10-9-12-9 4-20 3-27 0-2 3-3 6-4 11z"
          }
          fill={hair}
        />
      )}
      <circle cx="33" cy="39" r="2.1" fill="#1f2937" />
      <circle cx="47" cy="39" r="2.1" fill="#1f2937" />
      {glasses && (
        <g fill="none" stroke="#1f2937" strokeWidth="1.8">
          <circle cx="33" cy="39" r="6" />
          <circle cx="47" cy="39" r="6" />
          <path d="M39 39h2" />
        </g>
      )}
      <path d="M34 48q6 6 12 0" fill="none" stroke={beard ? "#fff" : "#1f2937"} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

const Heart = ({ x, y, s = 1, fill = "#e11d48" }: { x: number; y: number; s?: number; fill?: string }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M12 21S1 14.5 1 7.2C1 3.6 3.8 1 7 1c2.3 0 4.1 1.2 5 3 .9-1.8 2.7-3 5-3 3.2 0 6 2.6 6 6.2C23 14.5 12 21 12 21z"
    fill={fill}
  />
);

const Spark = ({ x, y, s = 1, fill = "#fde047" }: { x: number; y: number; s?: number; fill?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-9l2.5 6.5L9 0 2.5 2.5 0 9l-2.5-6.5L-9 0l6.5-2.5z" fill={fill} />
);

function Art({ viewBox, label, className, children }: { viewBox: string; label?: string; className?: string; children: ReactNode }) {
  return (
    <svg
      className={`mdp-art ${className ?? ""}`}
      viewBox={viewBox}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {children}
    </svg>
  );
}

/* ── Topic tiles ───────────────────────────────────────────────────────────────────────────────────────── */

/** Both stops keep white text at WCAG AA (4.5:1). */
export const TOPIC_COLORS: Record<string, [string, string]> = {
  SOCIAL: ["#0756d6", "#0866ff"],
  STARTUP: ["#9a3412", "#c2410c"],
  AI: ["#5b21b6", "#4f46e5"],
  DEVELOPER: ["#115e59", "#0f766e"],
  CORPORATE: ["#1e293b", "#475569"],
  NIGHTLIFE: ["#4c1d95", "#a21caf"],
  MUSIC: ["#9f1239", "#e11d48"],
  TRAVEL: ["#075985", "#0369a1"],
  DATING: ["#9d174d", "#db2777"],
  FOOD: ["#92400e", "#b45309"],
  SPORTS: ["#14532d", "#15803d"],
  ARTS: ["#6b21a8", "#9333ea"],
  OTHER: ["#164e63", "#0e7490"],
};

const TOPIC_MOTIFS: Record<string, ReactNode> = {
  SOCIAL: (
    <>
      <circle cx="104" cy="38" r="13" fill="#fed7aa" />
      <path d="M82 80c0-18 9-27 22-27s22 9 22 27z" fill="#fde047" />
      <circle cx="134" cy="34" r="13" fill="#c68642" />
      <path d="M112 80c0-20 9-31 22-31s22 11 22 31z" fill="#fff" />
    </>
  ),
  STARTUP: (
    <g transform="rotate(28 120 42)">
      <path d="M120 6c13 12 17 30 14 48h-28c-3-18 1-36 14-48z" fill="#fff" />
      <circle cx="120" cy="30" r="6" fill="#0ea5e9" />
      <path d="M106 42l-10 16 12-3zM134 42l10 16-12-3z" fill="#fdba74" />
      <path d="M112 57h16l-8 18z" fill="#fde047" />
    </g>
  ),
  AI: (
    <>
      <path d="M96 22l26 18 26-20M122 40l-22 24M122 40l26 22" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" />
      <circle cx="122" cy="40" r="13" fill="#fff" />
      <Spark x={122} y={40} fill="#6d28d9" />
      <circle cx="96" cy="22" r="7" fill="#fde047" />
      <circle cx="149" cy="20" r="6" fill="#67e8f9" />
      <circle cx="100" cy="65" r="6" fill="#f0abfc" />
      <circle cx="149" cy="63" r="7" fill="#86efac" />
    </>
  ),
  DEVELOPER: (
    <>
      <rect x="84" y="14" width="66" height="46" rx="6" fill="#fff" />
      <rect x="89" y="19" width="56" height="36" rx="3" fill="#0f172a" />
      <path d="M102 29l-7 8 7 8M120 29l7 8-7 8M114 27l-5 20" stroke="#5eead4" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M76 62h82l-6 8H82z" fill="#cbd5e1" />
    </>
  ),
  CORPORATE: (
    <>
      <rect x="90" y="24" width="28" height="56" rx="3" fill="#93c5fd" />
      <rect x="114" y="8" width="34" height="72" rx="3" fill="#fff" />
      <path d="M121 18h6M134 18h6M121 30h6M134 30h6M121 42h6M134 42h6M121 54h6M134 54h6" stroke="#475569" strokeWidth="5" />
      <path d="M97 36h5M106 36h5M97 48h5M106 48h5" stroke="#1e3a8a" strokeWidth="5" />
    </>
  ),
  NIGHTLIFE: (
    <>
      <path d="M124 30L86 80h26zM124 30l40 50h-28z" fill="#fde047" opacity=".25" />
      <path d="M124 0v12" stroke="#fff" strokeWidth="2" />
      <circle cx="124" cy="32" r="21" fill="#f5d0fe" />
      <path d="M103 32h42M124 11v42M108 20q16 8 32 0M108 44q16-8 32 0M114 13q-9 19 0 38M134 13q9 19 0 38" stroke="#a21caf" strokeWidth="1.6" fill="none" />
      <Spark x={152} y={16} s={0.8} />
      <Spark x={96} y={58} s={0.6} fill="#fff" />
    </>
  ),
  MUSIC: (
    <>
      <path d="M88 52v-8M96 60V36M104 52v-8M144 56V40M152 64V32" stroke="#fda4af" strokeWidth="4" strokeLinecap="round" />
      <path d="M118 18l20-6v36" stroke="#fff" strokeWidth="5" fill="none" strokeLinejoin="round" />
      <path d="M118 18v38" stroke="#fff" strokeWidth="5" />
      <ellipse cx="112" cy="57" rx="9" ry="7" fill="#fff" />
      <ellipse cx="132" cy="50" rx="9" ry="7" fill="#fde047" />
    </>
  ),
  TRAVEL: (
    <>
      <circle cx="122" cy="44" r="27" fill="#7dd3fc" />
      <path d="M103 30q12-9 18 0t-6 14-13 2zM124 50q14-8 20 2-4 12-14 16-8-8-6-18z" fill="#4ade80" />
      <path d="M86 66q36 14 72-40" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <path d="M162 14l-20 8 7 4 1 8z" fill="#fff" />
    </>
  ),
  DATING: (
    <>
      <Heart x={92} y={14} s={2} fill="#fff" />
      <Heart x={122} y={36} s={1.5} fill="#fda4af" />
      <Spark x={146} y={20} s={0.8} />
    </>
  ),
  FOOD: (
    <>
      <circle cx="122" cy="42" r="28" fill="#fff" />
      <circle cx="122" cy="42" r="20" fill="#fed7aa" />
      <path d="M110 48q0-16 12-16t12 16z" fill="#dc2626" />
      <path d="M106 48h32" stroke="#92400e" strokeWidth="4" strokeLinecap="round" />
      <path d="M86 20v12q0 5 4 5v28M90 20v14M94 20v12q0 5-4 5M156 65V20q-8 4-7 22h7" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  SPORTS: (
    <>
      <circle cx="122" cy="42" r="26" fill="#fff" />
      <path d="M122 30l11 8-4 13h-14l-4-13z" fill="#14532d" />
      <path d="M122 30V16M133 38l13-5M129 51l8 12M115 51l-8 12M111 38l-13-5" stroke="#14532d" strokeWidth="3" />
      <path d="M82 22h12M78 34h10M82 60h12" stroke="#86efac" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  ARTS: (
    <>
      <path d="M122 14c20 0 32 12 32 26 0 10-8 13-16 12s-10 4-7 9-2 8-9 8c-18 0-32-12-32-28s14-27 32-27z" fill="#fff" />
      <circle cx="106" cy="32" r="5" fill="#e11d48" />
      <circle cx="122" cy="26" r="5" fill="#f59e0b" />
      <circle cx="138" cy="33" r="5" fill="#0ea5e9" />
      <circle cx="104" cy="48" r="5" fill="#16a34a" />
    </>
  ),
  OTHER: (
    <>
      <Spark x={122} y={40} s={3} fill="#fff" />
      <Spark x={148} y={20} s={1.2} />
      <Spark x={94} y={62} s={1.2} fill="#67e8f9" />
    </>
  ),
};

export type Topic = keyof typeof TOPIC_MOTIFS;

/** Decorative tile background: solid, AA-safe colour on the left for a label, a small drawing on the right. */
export function TopicArt({ topic, bare }: { topic: string; /** Only the drawing, for a surface that has its own colour. */ bare?: boolean }) {
  const key = TOPIC_MOTIFS[topic] ? topic : "OTHER";
  const [from, to] = TOPIC_COLORS[key];
  const id = `topic-${key}`;
  if (bare)
    return (
      <svg viewBox="76 0 90 80" aria-hidden="true">
        {TOPIC_MOTIFS[key]}
      </svg>
    );
  return (
    <svg viewBox="0 0 170 80" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect x="-400" width="570" height="80" fill={from} />
      <rect width="170" height="80" fill={`url(#${id})`} />
      <circle cx="122" cy="42" r="52" fill="#fff" opacity=".07" />
      <g className="pk-topic">{TOPIC_MOTIFS[key]}</g>
    </svg>
  );
}

/* ── Generated city skylines ──────────────────────────────────────────────────────────────────────────── */

const SKIES: { sky: [string, string]; sun: string; back: string; front: string; ground: string; win: string }[] = [
  { sky: ["#1d4ed8", "#93c5fd"], sun: "#fde047", back: "#60a5fa", front: "#1e3a8a", ground: "#172554", win: "#fde68a" },
  { sky: ["#c2410c", "#fcd34d"], sun: "#fff7ed", back: "#fb923c", front: "#7c2d12", ground: "#431407", win: "#fef08a" },
  { sky: ["#6d28d9", "#f0abfc"], sun: "#fdf4ff", back: "#a78bfa", front: "#4c1d95", ground: "#2e1065", win: "#fde68a" },
  { sky: ["#0f766e", "#99f6e4"], sun: "#fef9c3", back: "#2dd4bf", front: "#134e4a", ground: "#042f2e", win: "#fef08a" },
  { sky: ["#be123c", "#fda4af"], sun: "#ffedd5", back: "#fb7185", front: "#881337", ground: "#4c0519", win: "#fde68a" },
  { sky: ["#1e1b4b", "#6366f1"], sun: "#e0e7ff", back: "#4f46e5", front: "#1e1b4b", ground: "#0f0d2e", win: "#fde047" },
];

function hash(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Repeatable whole numbers for a seed, so the server and the browser draw the same picture. */
function sequence(seed: string) {
  let state = hash(seed) || 1;
  return (min: number, max: number) => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
    state = (state ^ (state >>> 13)) >>> 0;
    return min + (state % (max - min + 1));
  };
}

/**
 * A made-up skyline that is always the same for the same seed. Decorative only: it does not show real buildings, so
 * it carries no alternative text and callers must not present it as a picture of the place.
 */
export function SkylineArt({ seed, tone }: { seed: string; /** List position: neighbours then never share a palette. */ tone?: number }) {
  const next = sequence(seed);
  const c = SKIES[(tone ?? hash(seed)) % SKIES.length];
  const id = `sky-${seed.replace(/[^a-z0-9-]/gi, "")}`;
  const back: ReactNode[] = [];
  for (let x = -6, i = 0; x < 330; i++) {
    const w = next(22, 40);
    const h = next(38, 86);
    back.push(<rect key={i} x={x} y={140 - h} width={w} height={h} fill={c.back} />);
    x += w + next(0, 5);
  }
  const front: ReactNode[] = [];
  for (let x = -8, i = 0; x < 330; i++) {
    const w = next(30, 50);
    const h = next(30, 78);
    const y = 142 - h;
    const roof = next(0, 4);
    front.push(
      <g key={i}>
        {roof === 0 && <path d={`M${x} ${y}h${w}l${-w / 2}-18z`} fill={c.front} />}
        {roof === 1 && <path d={`M${x} ${y + 1}a${w / 2} ${w / 2.6} 0 0 1 ${w} 0z`} fill={c.front} />}
        {roof === 2 && <path d={`M${x + w / 2} ${y}v-20`} stroke={c.front} strokeWidth="3" />}
        <rect x={x} y={y} width={w} height={h} fill={c.front} />
        {Array.from({ length: Math.floor((h - 8) / 14) * Math.floor((w - 8) / 11) }, (_, n) => {
          const cols = Math.floor((w - 8) / 11);
          return next(0, 2) ? (
            <rect key={n} x={x + 7 + (n % cols) * 11} y={y + 8 + Math.floor(n / cols) * 14} width="5" height="7" rx="1" fill={c.win} />
          ) : null;
        })}
      </g>,
    );
    x += w + next(2, 10);
  }
  return (
    <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={c.sky[0]} />
          <stop offset="1" stopColor={c.sky[1]} />
        </linearGradient>
      </defs>
      <rect y="-200" width="320" height="201" fill={c.sky[0]} />
      <rect width="320" height="150" fill={`url(#${id})`} />
      <circle cx={next(60, 260)} cy={next(62, 76)} r="16" fill={c.sun} />
      <g fill="#fff" opacity=".35">
        <rect x={next(14, 90)} y="26" width="44" height="9" rx="4.5" />
        <rect x={next(190, 250)} y="44" width="52" height="9" rx="4.5" />
      </g>
      {back}
      {front}
      <rect y="140" width="320" height="10" fill={c.ground} />
    </svg>
  );
}

/* ── Page heroes ──────────────────────────────────────────────────────────────────────────────────────── */

/** Friends at an open-air night out. */
/** Used only by the Open Graph share cards (og route); in-page artwork is retired in v4. */
export function FriendsOutArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 520 360" label="Illustration: a group of friends at an open-air evening event" className={className}>
      <defs>
        <linearGradient id="fo-sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#1e1b4b" />
          <stop offset=".6" stopColor="#6d28d9" />
          <stop offset="1" stopColor="#fb7185" />
        </linearGradient>
        <clipPath id="fo-clip">
          <rect x="20" y="20" width="480" height="320" rx="32" />
        </clipPath>
      </defs>
      <g clipPath="url(#fo-clip)">
        <rect x="20" y="20" width="480" height="320" fill="url(#fo-sky)" />
        <circle cx="408" cy="92" r="34" fill="#fef3c7" />
        <g fill="#4c1d95">
          <rect x="20" y="168" width="54" height="150" />
          <rect x="80" y="132" width="50" height="190" />
          <rect x="136" y="178" width="60" height="140" />
          <rect x="330" y="150" width="52" height="170" />
          <rect x="388" y="186" width="48" height="140" />
          <rect x="442" y="140" width="60" height="180" />
        </g>
        <g fill="#fde68a">
          <path d="M32 184h8v11h-8zM52 184h8v11h-8zM32 208h8v11h-8zM92 148h8v11h-8zM110 148h8v11h-8zM92 172h8v11h-8zM110 196h8v11h-8zM342 168h8v11h-8zM362 168h8v11h-8zM362 192h8v11h-8zM456 158h8v11h-8zM478 158h8v11h-8zM456 182h8v11h-8zM478 206h8v11h-8z" />
        </g>
        <path d="M20 62q120 66 240 16t240 8" fill="none" stroke="#fff" strokeWidth="2" opacity=".7" />
        <g>
          <circle cx="72" cy="86" r="7" fill="#fde047" className="mdp-art-twinkle" />
          <circle cx="132" cy="101" r="7" fill="#86efac" className="mdp-art-twinkle-2" />
          <circle cx="194" cy="98" r="7" fill="#fda4af" className="mdp-art-twinkle" />
          <circle cx="262" cy="78" r="7" fill="#7dd3fc" className="mdp-art-twinkle-2" />
          <circle cx="330" cy="63" r="7" fill="#fde047" className="mdp-art-twinkle" />
        </g>
        <rect x="20" y="300" width="480" height="40" fill="#2e1065" />
        <Person x={62} y={196} scale={1.25} skin="#8d5524" hair="#1c1917" style="curly" top="#f59e0b" />
        <Person x={352} y={190} scale={1.3} skin="#f1c27d" hair="#7c2d12" style="short" beard top="#14b8a6" />
        <Person x={154} y={172} scale={1.45} skin="#ffdbac" hair="#b45309" style="long" top="#0866ff" />
        <Person x={252} y={178} scale={1.42} skin="#c68642" hair="#292524" style="bun" glasses top="#e11d48" />
      </g>
      <g className="mdp-art-float">
        <rect x="6" y="118" width="118" height="54" rx="14" fill="#fff" />
        <rect x="16" y="128" width="34" height="34" rx="9" fill="#e11d48" />
        <path d="M28 151v-14l12-3v13" stroke="#fff" strokeWidth="3" fill="none" />
        <circle cx="26" cy="151" r="3.5" fill="#fff" />
        <circle cx="38" cy="148" r="3.5" fill="#fff" />
        <rect x="58" y="134" width="54" height="8" rx="4" fill="#1e293b" />
        <rect x="58" y="149" width="36" height="7" rx="3.5" fill="#94a3b8" />
      </g>
      <g className="mdp-art-float-delay">
        <path d="M396 34h94a14 14 0 0 1 14 14v26a14 14 0 0 1-14 14h-72l-16 14v-14h-6a14 14 0 0 1-14-14V48a14 14 0 0 1 14-14z" fill="#fff" />
        <rect x="396" y="48" width="76" height="8" rx="4" fill="#0866ff" />
        <rect x="396" y="63" width="50" height="7" rx="3.5" fill="#94a3b8" />
      </g>
    </Art>
  );
}

/** Two example dating cards. Deliberately without names, ages or photos: these are not real people. */
/** v4: decorative in-page illustration retired; kept as a no-op so callers stay valid. */
export function DatingDuoArt(_props: { className?: string }) {
  void _props;
  return null;
}

/** A folded city map with pins, a calendar and a ticket. */
/** v4: decorative in-page illustration retired; kept as a no-op so callers stay valid. */
export function CityGuideArt(_props: { className?: string }) {
  void _props;
  return null;
}

/** An open gift with plan cards: every paid plan costs nothing during launch. */
/** v4: decorative in-page illustration retired; kept as a no-op so callers stay valid. */
export function LaunchGiftArt(_props: { className?: string }) {
  void _props;
  return null;
}

/** A shield with a check mark next to a chat bubble and a block sign. */
/** v4: decorative in-page illustration retired; kept as a no-op so callers stay valid. */
export function SafetyArt(_props: { className?: string }) {
  void _props;
  return null;
}
