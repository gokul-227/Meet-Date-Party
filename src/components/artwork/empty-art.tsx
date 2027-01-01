// Small drawings for empty lists, one per kind of content. Original art; decorative, because the title below says the
// same in words. The backdrop uses the theme's soft tint, so each one works in light and dark.
import type { ReactNode } from "react";

const spark = (x: number, y: number, s: number, fill: string, late?: boolean) => (
  <path className={late ? "mdp-art-twinkle-2" : "mdp-art-twinkle"} d={`M${x} ${y - 9 * s}l${2.5 * s} ${6.5 * s} ${6.5 * s} ${2.5 * s}-${6.5 * s} ${2.5 * s}-${2.5 * s} ${6.5 * s}-${2.5 * s}-${6.5 * s}-${6.5 * s}-${2.5 * s} ${6.5 * s}-${2.5 * s}z`} fill={fill} />
);
const face = (x: number, y: number, skin: string, hair: string, top: string) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-17 34c0-16 7-23 17-23s17 7 17 23z" fill={top} />
    <circle r="12" fill={skin} />
    <path d="M-12-1c-2-18 26-18 24 0-5-3-8-5-9-8-4 5-9 7-15 8z" fill={hair} />
    <path d="M-4 5q4 4 8 0" stroke="#1f2937" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    <circle cx="-4" cy="0" r="1.2" fill="#1f2937" />
    <circle cx="4" cy="0" r="1.2" fill="#1f2937" />
  </g>
);

const DRAWINGS = {
  calendar: (
    <>
      <g className="mdp-art-float">
        <rect x="42" y="26" width="76" height="64" rx="12" fill="#fff" stroke="#cbd5e1" strokeWidth="2" />
        <path d="M42 44V38a12 12 0 0 1 12-12h52a12 12 0 0 1 12 12v6z" fill="#e11d48" />
        <path d="M60 20v12M100 20v12" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
        <g fill="#e2e8f0">
          <rect x="52" y="52" width="12" height="10" rx="3" />
          <rect x="74" y="52" width="12" height="10" rx="3" fill="#e4004f" />
          <rect x="96" y="52" width="12" height="10" rx="3" />
          <rect x="52" y="70" width="12" height="10" rx="3" fill="#7c3aed" />
          <rect x="74" y="70" width="12" height="10" rx="3" />
          <rect x="96" y="70" width="12" height="10" rx="3" fill="#f7b928" />
        </g>
      </g>
      {spark(132, 30, 1, "#8b5cf6")}
    </>
  ),
  ticket: (
    <>
      <g transform="rotate(-10 80 56)">
        <path className="mdp-art-float" d="M36 32h88a6 6 0 0 1 6 6v8a10 10 0 0 0 0 20v8a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6v-8a10 10 0 0 0 0-20v-8a6 6 0 0 1 6-6z" fill="#f7b928" />
        <path d="M62 36v40" stroke="#92400e" strokeWidth="2" strokeDasharray="4 4" />
        <path d="M46 47l2.700 6.300 6.300 2.700-6.300 2.700L46 65l-2.700-6.300L37 56l6.300-2.700z" fill="#fff" />
        <rect x="72" y="44" width="46" height="7" rx="3.500" fill="#78350f" />
        <rect x="72" y="58" width="30" height="6" rx="3" fill="#b45309" />
      </g>
      {spark(130, 26, 0.9, "#e4004f")}
      {spark(30, 88, 0.7, "#e4405f", true)}
    </>
  ),
  people: (
    <>
      {face(52, 50, "#c68642", "#1c1917", "#f7b928")}
      {face(108, 50, "#fcd5b0", "#7c2d12", "#7c3aed")}
      {face(80, 44, "#8d5524", "#292524", "#e4004f")}
      {spark(132, 24, 0.8, "#8b5cf6")}
      {spark(28, 28, 0.7, "#e4405f", true)}
    </>
  ),
  chat: (
    <>
      <path className="mdp-art-float" d="M34 26h58a12 12 0 0 1 12 12v18a12 12 0 0 1-12 12H58L42 82V68h-8a12 12 0 0 1-12-12V38a12 12 0 0 1 12-12z" fill="#e4004f" />
      <g fill="#fff">
        <circle cx="46" cy="47" r="4" />
        <circle cx="62" cy="47" r="4" />
        <circle cx="78" cy="47" r="4" />
      </g>
      <path className="mdp-art-float-delay" d="M84 54h44a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10h-4v12l-14-12H84a10 10 0 0 1-10-10V64a10 10 0 0 1 10-10z" fill="#7c3aed" />
      <path d="M86 68h38M86 77h24" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  search: (
    <>
      <rect x="38" y="24" width="64" height="72" rx="9" fill="#fff" stroke="#cbd5e1" strokeWidth="2" />
      <rect x="48" y="36" width="44" height="7" rx="3.500" fill="#cbd5e1" />
      <rect x="48" y="50" width="30" height="7" rx="3.500" fill="#e2e8f0" />
      <rect x="48" y="64" width="38" height="7" rx="3.500" fill="#e2e8f0" />
      <g className="mdp-art-float">
        <path d="M114 82l14 14" stroke="#f59e0b" strokeWidth="9" strokeLinecap="round" />
        <circle cx="102" cy="68" r="19" fill="#bae6fd" stroke="#e4004f" strokeWidth="6" />
        <path d="M92 64a11 11 0 0 1 9-7" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" fill="none" />
      </g>
      {spark(126, 30, 0.8, "#8b5cf6")}
    </>
  ),
  saved: (
    <>
      <rect x="36" y="34" width="60" height="50" rx="9" fill="#8b5cf6" transform="rotate(-8 66 60)" />
      <rect x="62" y="34" width="60" height="50" rx="9" fill="#e4405f" transform="rotate(8 92 60)" />
      <path className="mdp-art-float" d="M60 22h40a6 6 0 0 1 6 6v64L80 74 54 92V28a6 6 0 0 1 6-6z" fill="#e4004f" />
      <path d="M80 34l4.500 10 10.500 1-8 7 2.500 10.500L80 57l-9.500 5.500L73 52l-8-7 10.500-1z" fill="#fde047" />
    </>
  ),
  place: (
    <>
      <path d="M24 46l36-12 40 12 36-12v48l-36 12-40-12-36 12z" fill="#dcfce7" />
      <path d="M60 34v48M100 46v48" stroke="#86efac" strokeWidth="2" />
      <path d="M24 74q40-24 60-6t52-14" stroke="#38bdf8" strokeWidth="7" fill="none" opacity=".7" />
      <g className="mdp-art-float">
        <path d="M80 76S56 54 56 38a24 24 0 0 1 48 0c0 16-24 38-24 38z" fill="#e11d48" />
        <circle cx="80" cy="38" r="9" fill="#fff" />
      </g>
    </>
  ),
  night: (
    <>
      <path d="M80 8v12" stroke="#94a3b8" strokeWidth="2" />
      <path d="M80 50L40 100h30zM80 50l40 50H92z" fill="#f7b928" opacity=".35" />
      <circle className="mdp-art-pulse" cx="80" cy="42" r="22" fill="#c084fc" />
      <path d="M58 42h44M80 20v44M64 30q16 8 32 0M64 54q16-8 32 0" stroke="#6d28d9" strokeWidth="1.600" fill="none" />
      {spark(116, 26, 1, "#f7b928")}
      {spark(44, 30, 0.8, "#38bdf8", true)}
    </>
  ),
  heart: (
    <>
      <path className="mdp-art-heart" d="M72 88S36 66 36 42c0-12 9-20 20-20 7 0 13 4 16 9 3-5 9-9 16-9 11 0 20 8 20 20 0 24-36 46-36 46z" fill="#e4405f" />
      <path className="mdp-art-float-delay" d="M112 92s-18-11-18-23c0-6 4.500-10 10-10 3.500 0 6.500 2 8 4.500 1.500-2.500 4.500-4.500 8-4.500 5.500 0 10 4 10 10 0 12-18 23-18 23z" fill="#f7b928" />
      {spark(120, 32, 0.9, "#8b5cf6")}
    </>
  ),
  bell: (
    <>
      <g className="mdp-art-float">
        <path d="M80 20c-17 0-27 13-27 29v17l-9 13h72l-9-13V49c0-16-10-29-27-29z" fill="#f7b928" />
        <path d="M69 83a11 11 0 0 0 22 0z" fill="#b45309" />
        <circle cx="80" cy="18" r="5" fill="#b45309" />
        <path d="M63 50c0-10 5-17 12-19" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".8" />
      </g>
      <circle cx="110" cy="34" r="12" fill="#7c3aed" />
      <path d="M104 34l4 4 8-8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  video: (
    <>
      <rect x="32" y="46" width="96" height="48" rx="9" fill="#1e293b" />
      <g transform="rotate(-8 32 42)">
        <rect x="32" y="30" width="96" height="14" rx="3" fill="#fff" stroke="#1e293b" strokeWidth="2" />
        <path d="M46 31h14l-9 12H37zM74 31h14l-9 12H65zM102 31h14l-9 12H93z" fill="#1e293b" />
      </g>
      <circle className="mdp-art-pulse" cx="80" cy="70" r="15" fill="#e4405f" />
      <path d="M75 62l14 8-14 8z" fill="#fff" />
    </>
  ),
  post: (
    <>
      <rect x="34" y="22" width="74" height="74" rx="10" fill="#fff" stroke="#cbd5e1" strokeWidth="2" />
      <path d="M42 30h58v34H42z" fill="#bae6fd" />
      <path d="M42 64l16-18 13 12 9-9 20 15z" fill="#7c3aed" />
      <circle cx="88" cy="40" r="6" fill="#f7b928" />
      <rect x="42" y="72" width="46" height="6" rx="3" fill="#cbd5e1" />
      <rect x="42" y="83" width="30" height="6" rx="3" fill="#e2e8f0" />
      <g className="mdp-art-float">
        <path d="M122 40l10 7-26 38-13 6 3-13z" fill="#e4405f" />
        <path d="M122 40l10 7 4-6-10-7z" fill="#8b5cf6" />
      </g>
    </>
  ),
  money: (
    <>
      <path d="M40 88V66h16v22zM64 88V52h16v36zM88 88V38h16v50z" fill="#7c3aed" />
      <path d="M34 92h92" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
      <path d="M40 50l26-16 14 8 26-22" stroke="#e4004f" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle className="mdp-art-float" cx="120" cy="64" r="15" fill="#f7b928" stroke="#b45309" strokeWidth="2.500" />
      <path d="M125 58a7.500 7.500 0 1 0 0 12M109 62h10M109 67h9" stroke="#78350f" strokeWidth="2.400" strokeLinecap="round" fill="none" />
    </>
  ),
  lock: (
    <>
      <path d="M62 52V40a18 18 0 0 1 36 0v12" stroke="#94a3b8" strokeWidth="8" fill="none" />
      <rect x="50" y="50" width="60" height="46" rx="11" fill="#e4004f" />
      <circle cx="80" cy="69" r="7" fill="#fff" />
      <path d="M80 72v12" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      {spark(124, 34, 0.9, "#f7b928")}
    </>
  ),
} satisfies Record<string, ReactNode>;

export type EmptyArtName = keyof typeof DRAWINGS;
export const EMPTY_ART_NAMES = Object.keys(DRAWINGS) as EmptyArtName[];

/** A small drawing for an empty list or page: a soft accent disc with the drawing on it. Decorative. */
export function EmptyArt({ name }: { name: EmptyArtName }) {
  return (
    <svg className="mdp-art ui-empty__art" viewBox="0 0 160 112" width={160} height={112} aria-hidden="true">
      <circle cx="80" cy="58" r="52" fill="var(--brand-soft)" />
      {DRAWINGS[name]}
    </svg>
  );
}
