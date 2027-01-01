// /admin/<module> screens served by the staff console (src/components/admin/console.tsx). Kept in a plain module
// so the server page can import it (a "use client" module would export a client reference, not the Set).
export const CONSOLE_SCREENS = new Set([
  "users", "staff", "queue", "moderation", "blocks", "creators", "age", "dating", "events", "venues", "organizers", "nightlife",
  "categories", "communities", "posts", "comments", "outings", "sources", "imports", "duplicates", "geo", "web", "jobs", "plans",
  "subscriptions", "purchases", "refunds", "revenue", "payouts", "support", "flags", "announcements", "integrations",
  "config", "incidents", "usage", "seo", "analytics", "audit", "security",
  // legacy paths, aliased in the console
  "reports", "matches", "payments", "transactions", "content",
]);
