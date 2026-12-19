// Single source of truth for vibrant category accents, gradients, and soft tints.
// Every category (community, event, venue, outing) gets its own colourful identity,
// readable in both light and dark modes.

export type CategoryStyle = {
  color: string;
  colorDark: string;
  soft: string;
  softDark: string;
  gradient: string;
  label: string;
};

export const CATEGORY_PALETTE: Record<string, CategoryStyle> = {
  SOCIAL: {
    color: "#0866ff",
    colorDark: "#6aa8ff",
    soft: "#e8f2ff",
    softDark: "rgba(8, 102, 255, 0.22)",
    gradient: "linear-gradient(135deg, #0866ff 0%, #4b8dff 100%)",
    label: "Social",
  },
  STARTUP: {
    color: "#d95f02",
    colorDark: "#ff9b4a",
    soft: "#fff0e2",
    softDark: "rgba(255, 122, 0, 0.22)",
    gradient: "linear-gradient(135deg, #ff7a00 0%, #f7b928 100%)",
    label: "Startups",
  },
  AI: {
    color: "#6d28d9",
    colorDark: "#b794f6",
    soft: "#f1ebff",
    softDark: "rgba(139, 92, 246, 0.24)",
    gradient: "linear-gradient(135deg, #7c3aed 0%, #0866ff 100%)",
    label: "AI",
  },
  DEVELOPER: {
    color: "#0f766e",
    colorDark: "#4fd1c5",
    soft: "#e0f7f4",
    softDark: "rgba(0, 163, 163, 0.22)",
    gradient: "linear-gradient(135deg, #00a3a3 0%, #0866ff 100%)",
    label: "Developer",
  },
  CORPORATE: {
    color: "#334155",
    colorDark: "#94a3b8",
    soft: "#e8edf3",
    softDark: "rgba(148, 163, 184, 0.22)",
    gradient: "linear-gradient(135deg, #334155 0%, #0866ff 100%)",
    label: "Corporate",
  },
  NIGHTLIFE: {
    color: "#c026d3",
    colorDark: "#e879f9",
    soft: "#fae8ff",
    softDark: "rgba(192, 38, 211, 0.22)",
    gradient: "linear-gradient(135deg, #8b5cf6 0%, #e4405f 100%)",
    label: "Nightlife",
  },
  MUSIC: {
    color: "#e11d48",
    colorDark: "#fb7185",
    soft: "#ffe4ea",
    softDark: "rgba(240, 40, 73, 0.22)",
    gradient: "linear-gradient(135deg, #f02849 0%, #ff7a00 100%)",
    label: "Music",
  },
  TRAVEL: {
    color: "#0284c7",
    colorDark: "#38bdf8",
    soft: "#e0f2fe",
    softDark: "rgba(2, 132, 199, 0.22)",
    gradient: "linear-gradient(135deg, #0284c7 0%, #00a3a3 100%)",
    label: "Travel",
  },
  DATING: {
    color: "#db2777",
    colorDark: "#f472b6",
    soft: "#fce7f3",
    softDark: "rgba(228, 64, 95, 0.24)",
    gradient: "linear-gradient(135deg, #e4405f 0%, #ff5c8a 100%)",
    label: "Dating",
  },
  FOOD: {
    color: "#b45309",
    colorDark: "#fbbf24",
    soft: "#fef3c7",
    softDark: "rgba(247, 185, 40, 0.22)",
    gradient: "linear-gradient(135deg, #f7b928 0%, #ff7a00 100%)",
    label: "Food & drink",
  },
  SPORTS: {
    color: "#15803d",
    colorDark: "#4ade80",
    soft: "#dcfce7",
    softDark: "rgba(49, 162, 76, 0.22)",
    gradient: "linear-gradient(135deg, #31a24c 0%, #00a3a3 100%)",
    label: "Sports",
  },
  ARTS: {
    color: "#7e22ce",
    colorDark: "#c084fc",
    soft: "#f3e8ff",
    softDark: "rgba(139, 92, 246, 0.24)",
    gradient: "linear-gradient(135deg, #8b5cf6 0%, #f7b928 100%)",
    label: "Arts",
  },
  OTHER: {
    color: "#0e7490",
    colorDark: "#22d3ee",
    soft: "#cffafe",
    softDark: "rgba(14, 116, 144, 0.22)",
    gradient: "linear-gradient(135deg, #00a3a3 0%, #31a24c 100%)",
    label: "More",
  },
};

const EVENT_SLUG_ALIASES: Record<string, string> = {
  concert: "MUSIC",
  festival: "MUSIC",
  "cultural-festival": "ARTS",
  techno: "NIGHTLIFE",
  "dj-night": "NIGHTLIFE",
  nightlife: "NIGHTLIFE",
  "food-drink": "FOOD",
  art: "ARTS",
  theatre: "ARTS",
  film: "ARTS",
  sports: "SPORTS",
  startup: "STARTUP",
  ai: "AI",
  developer: "DEVELOPER",
  hackathon: "DEVELOPER",
  networking: "CORPORATE",
  business: "CORPORATE",
  corporate: "CORPORATE",
  conference: "CORPORATE",
  workshop: "STARTUP",
  singles: "DATING",
  "speed-dating": "DATING",
  social: "SOCIAL",
  "social-dinner": "FOOD",
  "private-party": "NIGHTLIFE",
  community: "SOCIAL",
  travel: "TRAVEL",
  college: "SOCIAL",
  lgbtq: "ARTS",
  family: "SPORTS",
  adult: "NIGHTLIFE",
};

export function categoryStyle(raw: string | null | undefined): CategoryStyle {
  if (!raw) return CATEGORY_PALETTE.SOCIAL;
  const upper = raw.toUpperCase();
  if (CATEGORY_PALETTE[upper]) return CATEGORY_PALETTE[upper];
  const alias = EVENT_SLUG_ALIASES[raw.toLowerCase()];
  if (alias && CATEGORY_PALETTE[alias]) return CATEGORY_PALETTE[alias];
  return CATEGORY_PALETTE.SOCIAL;
}

/** Deterministic accent index (0..7) for tiles that have no category. */
export function accentIndex(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 8;
}

export const ACCENT_GRADIENTS = [
  "linear-gradient(135deg, #0866ff 0%, #8b5cf6 100%)",
  "linear-gradient(135deg, #31a24c 0%, #00a3a3 100%)",
  "linear-gradient(135deg, #e4405f 0%, #ff7a00 100%)",
  "linear-gradient(135deg, #8b5cf6 0%, #e4405f 100%)",
  "linear-gradient(135deg, #f7b928 0%, #ff7a00 100%)",
  "linear-gradient(135deg, #00a3a3 0%, #0866ff 100%)",
  "linear-gradient(135deg, #f02849 0%, #8b5cf6 100%)",
  "linear-gradient(135deg, #0284c7 0%, #31a24c 100%)",
] as const;

export const ACCENT_SOLIDS = [
  "#0866ff",
  "#31a24c",
  "#e4405f",
  "#8b5cf6",
  "#ff7a00",
  "#00a3a3",
  "#f02849",
  "#0284c7",
] as const;
