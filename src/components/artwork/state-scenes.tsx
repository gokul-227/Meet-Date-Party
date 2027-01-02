// Large scenes for empty, loading and error states: one own drawing per place (tickets and a stage, a chat with
// hearts, a map with pins, a dance floor, a calendar, a bell, ...), drawn to sit on a strong party-colour gradient.
// Original art, decorative: the title beside it says the same in words. Parts carry st-l1..st-l4 so they float
// gently, each at its own pace (states-journey.css; still under reduced motion).
import type { ReactNode } from "react";
import type { EmptyArtName } from "./empty-art";

const PINK = "#e4004f", RED = "#dc2626", VIOLET = "#7c3aed", GOLD = "#f7b928", INK = "#1f1235";

/** The colour of each place's gradient: party colours only (dark pink, red, violet, gold). */
export const SCENE_TONE: Record<EmptyArtName, "pink" | "red" | "violet" | "gold"> = {
  chat: "pink",
  heart: "pink",
  post: "pink",
  ticket: "red",
  place: "red",
  video: "red",
  people: "violet",
  search: "violet",
  night: "violet",
  lock: "violet",
  saved: "gold",
  bell: "gold",
  money: "gold",
  calendar: "gold",
};

const spark = (x: number, y: number, s: number, fill = "#fff", cls = "st-l3") => (
  <path
    className={cls}
    d={`M${x} ${y - 10 * s}l${3 * s} ${7 * s} ${7 * s} ${3 * s}-${7 * s} ${3 * s}-${3 * s} ${7 * s}-${3 * s}-${7 * s}-${7 * s}-${3 * s} ${7 * s}-${3 * s}z`}
    fill={fill}
  />
);
const heart = (x: number, y: number, s: number, fill: string, cls = "st-l2") => (
  <path
    className={cls}
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M0 6C-3-3-16-3-16 7c0 8 10 14 16 19 6-5 16-11 16-19 0-10-13-10-16-1z"
    fill={fill}
  />
);
const face = (x: number, y: number, r: number, skin: string, hair: string, top: string) => (
  <g transform={`translate(${x} ${y}) scale(${r / 12})`}>
    <path d="M-17 34c0-16 7-23 17-23s17 7 17 23z" fill={top} />
    <circle r="12" fill={skin} />
    <path d="M-12-1c-2-18 26-18 24 0-5-3-8-5-9-8-4 5-9 7-15 8z" fill={hair} />
    <path d="M-4 5q4 4 8 0" stroke={INK} strokeWidth="1.6" strokeLinecap="round" fill="none" />
    <circle cx="-4" cy="0" r="1.2" fill={INK} />
    <circle cx="4" cy="0" r="1.2" fill={INK} />
  </g>
);
/** Faint white light behind each drawing. */
const glow = (
  <g className="st-l0">
    <circle cx="200" cy="130" r="112" fill="#fff" opacity=".1" />
    <circle cx="300" cy="60" r="46" fill="#fff" opacity=".08" />
    <circle cx="88" cy="206" r="34" fill="#fff" opacity=".08" />
  </g>
);
/** Text lines on a white card. */
const lines = (x: number, y: number, w: number, fill = "#e9e3f3") => (
  <>
    <rect x={x} y={y} width={w} height="9" rx="4.5" fill={fill} />
    <rect x={x} y={y + 16} width={w * 0.66} height="8" rx="4" fill={fill} />
  </>
);

const SCENES: Record<EmptyArtName, ReactNode> = {
  // Tickets in front of a lit stage.
  ticket: (
    <>
      <g className="st-l0">
        <path d="M120 20 70 210h100z" fill="#fff" opacity=".12" />
        <path d="M280 20 230 210h100z" fill="#fff" opacity=".12" />
      </g>
      <g className="st-l1">
        <path d="M60 196h280l-22 36H82z" fill="#2a0a1d" opacity=".55" />
        <rect x="70" y="60" width="260" height="136" rx="14" fill="#3b0a24" opacity=".5" />
        <path d="M70 74c40 26 80 26 130 0 50 26 90 26 130 0V60H70z" fill={GOLD} />
        <circle cx="120" cy="40" r="10" fill="#fff" />
        <circle cx="280" cy="40" r="10" fill="#fff" />
        <g fill="#fff" opacity=".9">
          <circle cx="170" cy="150" r="9" />
          <rect x="163" y="160" width="14" height="30" rx="6" />
          <circle cx="230" cy="146" r="9" />
          <rect x="223" y="156" width="14" height="34" rx="6" />
          <path d="M236 160l22-24" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        </g>
      </g>
      <g className="st-l2" transform="rotate(-9 150 190)">
        <path d="M96 166h112a8 8 0 0 1 8 8v8a11 11 0 0 0 0 22v8a8 8 0 0 1-8 8H96a8 8 0 0 1-8-8v-8a11 11 0 0 0 0-22v-8a8 8 0 0 1 8-8z" fill="#fff" />
        <path d="M128 170v48" stroke={RED} strokeWidth="2.5" strokeDasharray="4 4" />
        <rect x="140" y="182" width="58" height="9" rx="4.5" fill={RED} />
        <rect x="140" y="198" width="38" height="8" rx="4" fill="#fbc9cf" />
        {heart(108, 188, 0.55, PINK, "")}
      </g>
      <g className="st-l4" transform="rotate(11 280 176)">
        <path d="M236 150h84a7 7 0 0 1 7 7v7a10 10 0 0 0 0 20v7a7 7 0 0 1-7 7h-84a7 7 0 0 1-7-7v-7a10 10 0 0 0 0-20v-7a7 7 0 0 1 7-7z" fill={GOLD} />
        <path d="M262 154v40" stroke="#7c2d12" strokeWidth="2.5" strokeDasharray="4 4" />
        <rect x="272" y="166" width="42" height="8" rx="4" fill="#7c2d12" />
        <rect x="272" y="180" width="28" height="7" rx="3.5" fill="#b45309" />
      </g>
      {spark(52, 52, 1.2)}
      {spark(350, 112, 0.9, GOLD)}
    </>
  ),
  // A chat with hearts.
  chat: (
    <>
      {glow}
      <g className="st-l1">
        <path d="M70 52h170a20 20 0 0 1 20 20v52a20 20 0 0 1-20 20h-128l-30 24 6-24H70a20 20 0 0 1-20-20V72a20 20 0 0 1 20-20z" fill="#fff" />
        {face(92, 90, 16, "#c68642", "#1c1917", GOLD)}
        <rect x="122" y="78" width="112" height="10" rx="5" fill="#f4c6d6" />
        <rect x="122" y="96" width="80" height="9" rx="4.5" fill="#f1e5ea" />
        <rect x="122" y="112" width="96" height="9" rx="4.5" fill="#f1e5ea" />
      </g>
      <g className="st-l2">
        <path d="M180 140h140a20 20 0 0 1 20 20v30a20 20 0 0 1-20 20h-8l4 22-30-22h-106a20 20 0 0 1-20-20v-30a20 20 0 0 1 20-20z" fill={PINK} />
        <circle cx="212" cy="175" r="6" fill="#fff" />
        <circle cx="232" cy="175" r="6" fill="#fff" opacity=".8" />
        <circle cx="252" cy="175" r="6" fill="#fff" opacity=".6" />
        {heart(300, 168, 0.7, "#fff", "")}
      </g>
      {heart(320, 66, 1.3, "#fff", "st-l3")}
      {heart(356, 110, 0.8, GOLD, "st-l4")}
      {heart(44, 190, 0.9, "#ffb3cb", "st-l4")}
      {spark(300, 24, 0.9)}
    </>
  ),
  // A folded map with pins.
  place: (
    <>
      {glow}
      <g className="st-l1">
        <path d="M60 70 140 48l100 26 100-26v150l-100 26-100-26-80 22z" fill="#fff" />
        <path d="M140 48v150M240 74v150" stroke="#f3d6da" strokeWidth="2" />
        <path d="M60 70 140 48v150l-80 22z" fill="#fde8eb" />
        <path d="M240 74l100-26v150l-100 26z" fill="#fde8eb" />
        <path d="M70 180c40-20 60 10 100-10s60-60 110-40 40 30 56 20" stroke="#fbbdc6" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M70 180c40-20 60 10 100-10s60-60 110-40 40 30 56 20" stroke="#fff" strokeWidth="2.5" strokeDasharray="6 7" fill="none" />
        <circle cx="110" cy="100" r="16" fill="#c7f0d8" />
        <circle cx="290" cy="170" r="20" fill="#c7f0d8" />
      </g>
      <g className="st-l2">
        <path d="M172 76c0-17 13-28 28-28s28 11 28 28c0 22-28 50-28 50s-28-28-28-50z" fill={RED} />
        <circle cx="200" cy="76" r="11" fill="#fff" />
      </g>
      <g className="st-l3">
        <path d="M94 118c0-12 9-20 20-20s20 8 20 20c0 16-20 36-20 36s-20-20-20-36z" fill={VIOLET} />
        <circle cx="114" cy="118" r="7" fill="#fff" />
      </g>
      <g className="st-l4">
        <path d="M272 134c0-12 9-20 20-20s20 8 20 20c0 16-20 36-20 36s-20-20-20-36z" fill={GOLD} />
        <circle cx="292" cy="134" r="7" fill="#fff" />
      </g>
      {spark(356, 40, 1)}
    </>
  ),
  // A dance floor under a mirror ball.
  night: (
    <>
      <g className="st-l0">
        <path d="M200 50 60 230h60z" fill="#fff" opacity=".1" />
        <path d="M200 50 340 230h-60z" fill="#fff" opacity=".1" />
        <path d="M200 50 180 230h40z" fill={PINK} opacity=".22" />
      </g>
      <g className="st-l1">
        <path d="M40 240 110 160h180l70 80z" fill="#1b0b33" opacity=".45" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => {
            // Perspective: the floor widens from 180 px at the back (y 164) to 320 px at the front (y 240).
            const w = (y: number) => 180 + ((y - 164) * 140) / 76;
            const x = (y: number, i: number) => 200 - w(y) / 2 + (i * w(y)) / 5;
            const t = 166 + r * 18.5, u = t + 16.5;
            const colors = [PINK, VIOLET, GOLD, "#fff", RED];
            return (
              <path
                key={`${r}-${c}`}
                d={`M${x(t, c) + 2} ${t}L${x(t, c + 1) - 2} ${t}L${x(u, c + 1) - 2} ${u}L${x(u, c) + 2} ${u}z`}
                fill={colors[(r * 2 + c) % 5]}
                opacity={(r + c) % 2 ? 0.95 : 0.6}
              />
            );
          }),
        )}
      </g>
      <g className="st-l2">
        <path d="M200 0v34" stroke="#fff" strokeWidth="2" />
        <circle cx="200" cy="62" r="30" fill="#e5e7f5" />
        <path d="M172 52h56M170 66h60M176 80h48M186 36c-4 18-4 44 0 54M214 36c4 18 4 44 0 54M200 32v60" stroke="#9ca3c9" strokeWidth="2" fill="none" />
        <circle cx="190" cy="50" r="5" fill="#fff" />
      </g>
      <g className="st-l3" fill="#fff">
        <path d="M84 70v34a9 9 0 1 1-5-8V76l26-6v28a9 9 0 1 1-5-8V76z" />
      </g>
      <g className="st-l4" fill={GOLD}>
        <path d="M312 96v28a8 8 0 1 1-5-7v-21z" />
      </g>
      {spark(338, 40, 1.1)}
      {spark(58, 150, 0.8, GOLD)}
    </>
  ),
  // A calendar page with a marked night out.
  calendar: (
    <>
      {glow}
      <g className="st-l1">
        <rect x="92" y="40" width="216" height="180" rx="22" fill="#fff" />
        <path d="M92 86V62a22 22 0 0 1 22-22h172a22 22 0 0 1 22 22v24z" fill={RED} />
        <path d="M136 28v26M264 28v26" stroke="#4a1d0a" strokeWidth="8" strokeLinecap="round" />
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect
              key={`${r}-${c}`}
              x={112 + c * 38}
              y={102 + r * 36}
              width="28"
              height="26"
              rx="7"
              fill={r === 1 && c === 2 ? PINK : r === 2 && c === 4 ? VIOLET : r === 0 && c === 1 ? GOLD : "#f3eef6"}
            />
          )),
        )}
      </g>
      {heart(202, 138, 0.5, "#fff", "st-l2")}
      <g className="st-l3">
        <circle cx="320" cy="190" r="34" fill={GOLD} />
        <circle cx="320" cy="190" r="26" fill="#fff" />
        <path d="M320 174v17l11 8" stroke="#7c2d12" strokeWidth="5" strokeLinecap="round" fill="none" />
      </g>
      {spark(70, 80, 1.2)}
      {spark(350, 60, 0.8, "#fff", "st-l4")}
    </>
  ),
  // A bell that rings, with a note arriving.
  bell: (
    <>
      {glow}
      <g className="st-l0" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".5">
        <path d="M118 80a100 100 0 0 0 0 110M96 62a128 128 0 0 0 0 146" />
        <path d="M282 80a100 100 0 0 1 0 110M304 62a128 128 0 0 1 0 146" />
      </g>
      <g className="st-l1">
        <path d="M200 40c-36 0-58 28-58 64v42l-18 26h152l-18-26v-42c0-36-22-64-58-64z" fill={GOLD} />
        <path d="M200 40c-20 0-34 14-38 30" stroke="#fde68a" strokeWidth="8" strokeLinecap="round" fill="none" />
        <rect x="190" y="26" width="20" height="18" rx="8" fill="#b45309" />
        <circle cx="200" cy="188" r="16" fill="#b45309" />
        <rect x="124" y="166" width="152" height="12" rx="6" fill="#d97706" />
      </g>
      <g className="st-l2">
        <circle cx="262" cy="56" r="20" fill={PINK} />
        <circle cx="262" cy="56" r="7" fill="#fff" />
      </g>
      <g className="st-l3">
        <rect x="252" y="176" width="120" height="52" rx="14" fill="#fff" />
        {face(276, 196, 11, "#fcd5b0", "#7c2d12", VIOLET)}
        {lines(296, 190, 62)}
      </g>
      {spark(70, 60, 1.1)}
      {spark(56, 196, 0.8, "#fff", "st-l4")}
    </>
  ),
  // Two profile cards and a heart between them.
  heart: (
    <>
      {glow}
      <g className="st-l1" transform="rotate(-10 140 130)">
        <rect x="80" y="46" width="120" height="168" rx="18" fill="#fff" />
        <rect x="90" y="56" width="100" height="112" rx="12" fill="#fbd3e0" />
        {face(140, 110, 26, "#8d5524", "#292524", PINK)}
        <rect x="92" y="180" width="60" height="10" rx="5" fill={INK} opacity=".8" />
        <rect x="92" y="196" width="80" height="8" rx="4" fill="#efe4ea" />
      </g>
      <g className="st-l4" transform="rotate(9 262 130)">
        <rect x="202" y="46" width="120" height="168" rx="18" fill="#fff" />
        <rect x="212" y="56" width="100" height="112" rx="12" fill="#e5dbff" />
        {face(262, 110, 26, "#fcd5b0", "#7c2d12", VIOLET)}
        <rect x="214" y="180" width="54" height="10" rx="5" fill={INK} opacity=".8" />
        <rect x="214" y="196" width="76" height="8" rx="4" fill="#efe4ea" />
      </g>
      <g className="st-l2">
        <circle cx="201" cy="206" r="30" fill={PINK} stroke="#fff" strokeWidth="5" />
        {heart(201, 196, 0.95, "#fff", "")}
      </g>
      {heart(340, 50, 1, GOLD, "st-l3")}
      {heart(58, 70, 0.8, "#ffb3cb", "st-l3")}
      {spark(360, 190, 0.9)}
    </>
  ),
  // Faces of people getting together.
  people: (
    <>
      {glow}
      <g className="st-l1">
        <rect x="70" y="92" width="260" height="120" rx="28" fill="#fff" opacity=".18" />
        <circle cx="200" cy="112" r="54" fill="#fff" />
        {face(200, 102, 30, "#8d5524", "#292524", PINK)}
      </g>
      <g className="st-l2">
        <circle cx="110" cy="152" r="40" fill="#fff" />
        {face(110, 146, 22, "#c68642", "#1c1917", GOLD)}
      </g>
      <g className="st-l4">
        <circle cx="290" cy="152" r="40" fill="#fff" />
        {face(290, 146, 22, "#fcd5b0", "#7c2d12", RED)}
      </g>
      <g className="st-l3">
        <circle cx="336" cy="70" r="20" fill={GOLD} />
        <path d="M336 60v20M326 70h20" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </g>
      {heart(68, 66, 0.9, "#ffb3cb", "st-l3")}
      {spark(200, 228, 0.9)}
    </>
  ),
  // A magnifier over result cards.
  search: (
    <>
      {glow}
      <g className="st-l1">
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={70} y={54 + i * 56} width="220" height="44" rx="14" fill="#fff" opacity={1 - i * 0.18} />
            <rect x={80} y={62 + i * 56} width="28" height="28" rx="9" fill={[PINK, VIOLET, GOLD][i]} />
            {lines(118, 66 + i * 56, 120)}
          </g>
        ))}
      </g>
      <g className="st-l2">
        <circle cx="268" cy="132" r="48" fill="#fff" opacity=".28" stroke="#fff" strokeWidth="14" />
        <path d="M302 166l42 42" stroke="#fff" strokeWidth="18" strokeLinecap="round" />
        <path d="M302 166l42 42" stroke={GOLD} strokeWidth="8" strokeLinecap="round" />
        <path d="M246 110a30 30 0 0 1 20-8" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
      </g>
      {spark(350, 60, 1.1, "#fff", "st-l3")}
      {spark(46, 200, 0.8, GOLD, "st-l4")}
    </>
  ),
  // A stack of saved cards with a ribbon.
  saved: (
    <>
      {glow}
      <g className="st-l4" transform="rotate(-8 160 140)">
        <rect x="96" y="64" width="150" height="160" rx="20" fill="#fff" opacity=".55" />
      </g>
      <g className="st-l1">
        <rect x="132" y="44" width="160" height="180" rx="20" fill="#fff" />
        <rect x="144" y="56" width="136" height="82" rx="12" fill="#fde7b0" />
        <circle cx="180" cy="88" r="14" fill="#fff" />
        <path d="M144 124l40-30 30 22 26-16 40 30v8H144z" fill="#f59e0b" opacity=".7" />
        {lines(146, 154, 120)}
        <rect x="146" y="190" width="50" height="18" rx="9" fill={PINK} />
      </g>
      <g className="st-l2">
        <path d="M262 30h44v80l-22-16-22 16z" fill={PINK} />
        <path d="M262 30h44v14h-44z" fill="#b8003c" />
      </g>
      {spark(86, 56, 1.2, "#fff", "st-l3")}
      {spark(346, 160, 0.9, "#fff", "st-l3")}
      {heart(330, 214, 0.7, "#ffe08a", "st-l4")}
    </>
  ),
  // A screen with a play button and a film strip.
  video: (
    <>
      {glow}
      <g className="st-l1">
        <rect x="72" y="44" width="256" height="160" rx="22" fill="#fff" />
        <rect x="84" y="56" width="232" height="120" rx="14" fill="#2a0a1d" />
        <path d="M84 150l60-44 46 32 40-26 86 56v8H84z" fill={RED} opacity=".55" />
        <circle cx="276" cy="86" r="14" fill={GOLD} />
        <rect x="84" y="186" width="232" height="6" rx="3" fill="#f3e4e6" />
        <rect x="84" y="186" width="96" height="6" rx="3" fill={RED} />
      </g>
      <g className="st-l2">
        <circle cx="200" cy="116" r="32" fill="#fff" />
        <path d="M190 100v32l28-16z" fill={RED} />
      </g>
      <g className="st-l3" transform="rotate(-14 70 200)">
        <rect x="30" y="184" width="84" height="34" rx="6" fill={GOLD} />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={38 + i * 20} y="190" width="10" height="8" rx="2" fill="#7c2d12" />
        ))}
      </g>
      {heart(346, 190, 1, "#fff", "st-l4")}
      {spark(350, 40, 1)}
    </>
  ),
  // A post with a picture and a like.
  post: (
    <>
      {glow}
      <g className="st-l1">
        <rect x="100" y="30" width="200" height="200" rx="22" fill="#fff" />
        {face(128, 60, 12, "#c68642", "#1c1917", PINK)}
        <rect x="148" y="52" width="70" height="9" rx="4.5" fill={INK} opacity=".8" />
        <rect x="148" y="66" width="44" height="7" rx="3.5" fill="#eadde4" />
        <rect x="114" y="92" width="172" height="92" rx="12" fill="#fbd3e0" />
        <circle cx="250" cy="118" r="14" fill={GOLD} />
        <path d="M114 170l46-40 34 26 30-20 62 38v10H114z" fill={PINK} opacity=".55" />
        {lines(114, 196, 130)}
      </g>
      <g className="st-l2">
        <path d="M300 146h54a16 16 0 0 1 16 16v24a16 16 0 0 1-16 16h-30l-18 16v-16h-6a16 16 0 0 1-16-16v-24a16 16 0 0 1 16-16z" fill={PINK} stroke="#fff" strokeWidth="4" />
        {heart(327, 164, 0.75, "#fff", "")}
      </g>
      {heart(64, 80, 1, "#ffb3cb", "st-l3")}
      {spark(70, 190, 1, "#fff", "st-l4")}
    </>
  ),
  // Coins and a card.
  money: (
    <>
      {glow}
      <g className="st-l1">
        <rect x="90" y="84" width="200" height="124" rx="20" fill="#fff" />
        <rect x="90" y="108" width="200" height="22" fill="#fde7b0" />
        <rect x="108" y="150" width="50" height="34" rx="8" fill={GOLD} />
        <rect x="176" y="156" width="90" height="9" rx="4.5" fill="#eadde4" />
        <rect x="176" y="172" width="60" height="8" rx="4" fill="#eadde4" />
      </g>
      <g className="st-l2">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <ellipse cx="300" cy={196 - i * 16} rx="40" ry="14" fill="#b45309" />
            <ellipse cx="300" cy={190 - i * 16} rx="40" ry="14" fill={GOLD} />
          </g>
        ))}
        <path d="M292 136h16" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="st-l3">
        <circle cx="120" cy="60" r="24" fill={GOLD} stroke="#fff" strokeWidth="4" />
        <path d="M120 48v24M112 54h12a5 5 0 0 1 0 10h-8a5 5 0 0 0 0 10h12" stroke="#7c2d12" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </g>
      {spark(350, 60, 1.1, "#fff", "st-l4")}
      {spark(60, 180, 0.8)}
    </>
  ),
  // A padlock with its key.
  lock: (
    <>
      {glow}
      <g className="st-l1">
        <path d="M160 104V80a40 40 0 0 1 80 0v24" stroke="#fff" strokeWidth="18" fill="none" />
        <rect x="128" y="100" width="144" height="120" rx="24" fill="#fff" />
        <rect x="128" y="100" width="144" height="26" rx="13" fill="#ede5ff" />
        <circle cx="200" cy="156" r="14" fill={VIOLET} />
        <path d="M200 160v26" stroke={VIOLET} strokeWidth="10" strokeLinecap="round" />
      </g>
      <g className="st-l2" transform="rotate(-24 310 160)">
        <circle cx="310" cy="140" r="22" fill="none" stroke={GOLD} strokeWidth="10" />
        <path d="M310 162v52M310 196h14M310 208h10" stroke={GOLD} strokeWidth="10" strokeLinecap="round" />
      </g>
      <g className="st-l3">
        <path d="M78 66l28 10v22c0 18-12 28-28 34-16-6-28-16-28-34V76z" fill={PINK} />
        <path d="M66 96l9 9 16-18" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {spark(340, 56, 1)}
      {spark(70, 200, 0.8, GOLD, "st-l4")}
    </>
  ),
};

/** The large drawing of a state card, for its place. */
export function StateScene({ name }: { name: EmptyArtName }) {
  return (
    <svg className="st-scene" viewBox="0 0 400 240" aria-hidden="true" focusable="false">
      {SCENES[name]}
    </svg>
  );
}
