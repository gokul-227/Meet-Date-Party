/** First path segments the app uses itself. A member's profile lives at /<username>, so these can never be usernames. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  // Social and account pages
  "home", "feed", "explore", "search", "notifications", "messages", "subscriptions", "bookmarks", "settings",
  "creator", "creators", "saved", "groups", "chats", "networking", "videos", "welcome", "account", "profile", "invite", "join",
  // Sign-in and account recovery
  "login", "logout", "register", "signup", "signin", "forgot-password", "reset-password", "verify-email", "complete-profile",
  // Discovery pages
  "dating", "discover", "events", "nightlife", "venues", "communities", "organizers", "artists", "cities", "go-together",
  "outings", "things-to-do", "ideas", "people", "everything", "calendar", "embed",
  // Information pages
  "about", "terms", "privacy", "safety", "contact", "impressum", "pricing", "help", "support",
  "community-guidelines", "cookies", "accessibility",
  // Technical paths
  "admin", "api", "og", "covers", "photos", "fonts", "media", "health", "robots", "sitemap", "sitemaps", "manifest", "icon", "favicon", "static", "assets",
  // Names that would look like the site itself speaking
  "administrator", "moderator", "official", "staff", "system", "security", "meetdateparty", "meet_date_party",
]);

export const isReservedUsername = (name: string) => RESERVED_USERNAMES.has(name.toLowerCase());
