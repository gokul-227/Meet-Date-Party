// Which permission each console screen needs, so the menu, shortcuts and buttons follow the staff role.
// The server enforces the same rules again (permissions.ts). Plain module: the type import keeps server code out of
// the browser bundle. tests/admin-screens.test.ts checks that this map agrees with the API rules.
import type { Permission } from "./permissions";

export const SCREEN_READ: Record<string, Permission> = {
  "": "dashboard.read",
  queue: "reports.read", moderation: "reports.read", dating: "reports.read",
  blocks: "content.read", creators: "content.read", age: "content.read", posts: "content.read", comments: "content.read",
  communities: "content.read", outings: "content.read", events: "content.read", venues: "content.read", organizers: "content.read",
  nightlife: "content.read", categories: "content.read", sources: "content.read", imports: "content.read", duplicates: "content.read", geo: "content.read", web: "content.read",
  users: "users.read", staff: "users.read",
  jobs: "data.manage",
  analytics: "platform.read", usage: "platform.read", seo: "platform.read", incidents: "platform.read", flags: "platform.read",
  announcements: "platform.read", integrations: "platform.read", config: "platform.read",
  support: "support.manage",
  audit: "audit.read", security: "audit.read",
  plans: "billing.read", subscriptions: "billing.read", purchases: "billing.read", refunds: "billing.read", revenue: "billing.read", payouts: "billing.read",
};

/** Screens a role may open but where changing something needs more. Used for the "you can look" note. */
export const SCREEN_CHANGE: Record<string, Permission> = {
  moderation: "reports.manage", dating: "reports.manage",
  blocks: "content.moderate", creators: "content.moderate", age: "content.moderate", posts: "content.moderate", comments: "content.moderate",
  communities: "content.moderate", outings: "content.moderate",
  events: "listings.manage", venues: "listings.manage", organizers: "listings.manage", nightlife: "listings.manage",
  categories: "platform.manage", sources: "data.manage", duplicates: "data.manage", web: "content.moderate",
};

/** Unknown screens are allowed here: the console shows its own "Unknown admin screen". */
export function canOpen(permissions: readonly string[], screen: string) {
  const need = SCREEN_READ[screen];
  return !need || permissions.includes(need);
}
export function canChange(permissions: readonly string[], screen: string) {
  const need = SCREEN_CHANGE[screen];
  return !need || permissions.includes(need);
}
