// The cookies and browser storage the site sets, shown on /cookies.
export type StorageRow = [name: string, purpose: string, lifetime: string];

// Audited against the code in December 2026 (src/lib/security.ts, src/lib/oauth.ts, src/lib/workos.ts,
// src/components/discovery/shell-widgets.tsx, the theme, search, sign-up prompt and 18+ toggles).
// tests/trust-pages.test.ts fails when a cookie name in the code is missing here.
export const COOKIES: StorageRow[] = [
  ["fo_session", "Keeps you signed in. HTTP-only, so page scripts cannot read it.", "7 days, or until you sign out"],
  ["mdp_oauth_google, mdp_oauth_microsoft", "Protects sign-in with Google or Microsoft against forgery. Set only when you choose that button.", "10 minutes, deleted when sign-in finishes"],
  ["mdp_workos_state", "The same protection when that sign-in goes through our identity provider, WorkOS.", "10 minutes, deleted when sign-in finishes"],
  ["mdp_city", "Remembers the city you picked so pages show nearby listings.", "1 year, or until you pick another city"],
];

export const LOCAL_STORAGE: StorageRow[] = [
  ["mdp_theme", "Your light, dark or system display choice.", "Until you change it or clear site data"],
  ["mdp_city", "The city you picked (name and link), shown in the city selector.", "Until you pick another city or clear site data"],
  ["mdp_adult", "Whether you chose to show 18+ events in listings (signed-in adults only).", "Until you change it or clear site data"],
  ["mdp-join-bar-dismissed", "When you closed the join bar, so it stays hidden.", "Kept, but ignored after 24 hours"],
];

export const SESSION_STORAGE: StorageRow[] = [
  ["mdp_adult_optin", "Whether you chose to see 18+ posts in this tab.", "Until you close the tab"],
  ["mdp:search:…", "Your recent searches, so you can repeat or clear them.", "Until you close the tab"],
  ["mdp-gate-intent", "The action you started before signing in (for example Going), so it can finish afterwards.", "Until it is used, at most 30 minutes, or the tab closes"],
  ["mdp-gate-toast", "A one-time confirmation message after you sign in.", "Until it is shown or the tab closes"],
  ["mdp-banner", "A copy of the site notice, so it is not fetched again on every page.", "Refreshed after 5 minutes, deleted when you close the tab"],
  ["mdp.attribution", "Campaign labels (utm_source, utm_medium, utm_campaign, utm_content) of the link you arrived from, sent once when you finish signing up. Not kept with Do Not Track or Global Privacy Control.", "Until sign-up or the tab closes"],
  ["mdp.tracked.…", "Marks that a visit or a screen was already counted in this tab, so it is counted once.", "Until you close the tab"],
];
