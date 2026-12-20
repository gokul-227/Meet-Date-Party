// Option lists for the dating screens. They mirror modules/dating/src/server/features.ts (the server validates).
export const INTENTION_LABELS: Record<string, string> = {
  long_term: "Long-term partner",
  long_term_open_short: "Long-term, open to short",
  short_term_fun: "Short-term fun",
  new_friends: "New friends",
  figuring_it_out: "Still figuring it out",
  event_companion: "Event companion",
};
export const PROMPT_TEXT: Record<string, string> = {
  simple_pleasures: "My simplest pleasures",
  green_flags: "Green flags I look for",
  typical_sunday: "A typical Sunday",
  best_travel: "The best trip I've taken",
  together_we: "Together we could",
  unusual_skill: "My most unusual skill",
  dating_me: "Dating me is like",
  first_date: "My ideal first date",
  looking_for: "I'm looking for",
  fun_fact: "A fun fact about me",
  hot_take: "My hottest take",
  comfort_food: "My go-to comfort food",
};
export const GENDERS: [string, string][] = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["nonbinary", "Nonbinary"],
];
export const GENDER_GROUPS: [string, string][] = [
  ["woman", "Women"],
  ["man", "Men"],
  ["nonbinary", "Nonbinary people"],
];
export const GENDER_IDENTITIES = [
  "Woman",
  "Man",
  "Non-binary",
  "Trans woman",
  "Trans man",
  "Genderqueer",
  "Genderfluid",
  "Agender",
  "Two-Spirit",
];
export const ORIENTATIONS = [
  "Straight",
  "Gay",
  "Lesbian",
  "Bisexual",
  "Pansexual",
  "Queer",
  "Asexual",
  "Demisexual",
  "Questioning",
];
export const REPORT_CATEGORIES: [string, string][] = [
  ["fake_profile", "Fake profile or catfishing"],
  ["harassment", "Harassment or threats"],
  ["inappropriate_content", "Inappropriate photos or messages"],
  ["scam_or_spam", "Scam, spam or asking for money"],
  ["underage", "May be under 18"],
  ["safety_concern", "Offline safety concern"],
  ["hate_speech", "Hate speech or discrimination"],
  ["other", "Something else"],
];
export const INTERESTS = [
  "Coffee",
  "Art",
  "Hiking",
  "Music",
  "Cooking",
  "Travel",
  "Books",
  "Photography",
  "Design",
  "Cinema",
  "Running",
  "Dogs",
];
export const ATTRIBUTES = ["Looking for", "My ideal Sunday", "Languages", "Lifestyle", "Job", "School"];

/** Short sentence for the filters a member has set, e.g. "Women and men, 22-45, within 60 km". */
export function filterSummary(p: { genders: string[]; min_age: number; max_age: number; distance_km: number; intentions?: string[]; only_matching_intentions?: boolean }) {
  const goals = (p.intentions ?? []).map((k) => INTENTION_LABELS[k as keyof typeof INTENTION_LABELS]).filter(Boolean);
  const who = GENDER_GROUPS.filter(([k]) => p.genders.includes(k)).map(([, v], i) => (i ? v.toLowerCase() : v));
  return {
    who: who.length === 3 ? "Everyone" : who.join(" and ") || "Nobody selected",
    age: `${p.min_age} to ${p.max_age}`,
    distance: `Within ${p.distance_km} km`,
    /** Goals also hide people, so an empty deck must be able to name them. Empty when nothing is set. */
    goals: goals.length ? goals.join(", ") : p.only_matching_intentions ? "Same as mine" : "",
  };
}
