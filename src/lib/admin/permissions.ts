// SEC-007: staff tiers and per-action permissions, enforced server-side by every admin API (console, admin-v2,
// admin-sources, legacy admin/action). Staff = role ADMIN; the tier is User.staffRole. A staff account with no tier
// (created by a script before this column existed) is treated as ADMIN: it keeps day-to-day access but cannot do
// OWNER-only things (grant or remove staff access). The migration made every existing ADMIN an OWNER.
import type { User } from "@prisma/client";
import { HttpError } from "@/lib/security";

export const STAFF_ROLES = ["SUPPORT", "MODERATOR", "ADMIN", "OWNER"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = {
  "dashboard.read": "SUPPORT",
  "users.read": "SUPPORT",
  "users.pii": "SUPPORT", // reveal a masked email / IP (each reveal is audited)
  "users.signout": "SUPPORT",
  "support.manage": "SUPPORT",
  "reports.read": "SUPPORT",
  "users.suspend": "MODERATOR",
  "content.moderate": "MODERATOR",
  "reports.manage": "MODERATOR",
  "content.read": "SUPPORT",
  "listings.manage": "MODERATOR",
  "users.role": "ADMIN", // SUBSCRIBER <-> CREATOR only; anything touching staff is staff.manage
  "users.delete": "ADMIN",
  "users.export": "ADMIN",
  "billing.read": "ADMIN",
  "billing.manage": "ADMIN", // refunds, entitlement revokes, payouts
  "platform.read": "ADMIN",
  "platform.manage": "ADMIN", // flags, config, announcements, incidents, categories
  "data.manage": "ADMIN", // sources, imports, jobs
  "audit.read": "ADMIN",
  "staff.manage": "OWNER", // grant/remove ADMIN role, change staff tier
} as const satisfies Record<string, StaffRole>;
export type Permission = keyof typeof PERMISSIONS;

const rank = (r: StaffRole) => STAFF_ROLES.indexOf(r);

/** Effective tier, or null when the account is not active staff. */
export function staffTier(u: Pick<User, "role" | "suspended"> & { staffRole?: StaffRole | null } | null | undefined): StaffRole | null {
  if (!u || u.role !== "ADMIN" || u.suspended) return null;
  return u.staffRole ?? "ADMIN";
}

export function can(u: Parameters<typeof staffTier>[0], p: Permission) {
  const t = staffTier(u);
  return !!t && rank(t) >= rank(PERMISSIONS[p]);
}

/** 403 unless the (already authenticated staff) user holds permission `p`. */
export function requirePermission(u: Parameters<typeof staffTier>[0], p: Permission) {
  if (!can(u, p)) throw new HttpError(403, `Your staff role does not allow this (${p}).`);
}

/** Everything the given user may do; sent to the console so it can hide buttons (the server still checks). */
export function permissionsOf(u: Parameters<typeof staffTier>[0]): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(u, p));
}

// ── Route → permission maps ──
const CONSOLE_GET: Record<string, Permission> = {
  dashboard: "dashboard.read", users: "users.read", staff: "users.read", queue: "reports.read", me: "dashboard.read",
  creators: "content.read", blocks: "content.read", posts: "content.read", comments: "content.read", outings: "content.read", events: "content.read", communities: "content.read",
  "web-feeds": "content.read", "web-posts": "content.read", "web-blocks": "content.read",
  support: "support.manage", jobs: "data.manage", serpapi: "data.manage", billing: "billing.read",
  flags: "platform.read", announcements: "platform.read", incidents: "platform.read", integrations: "platform.read", usage: "platform.read", seo: "platform.read",
  audit: "audit.read", security: "audit.read",
};
const CONSOLE_POST: Record<string, Permission> = {
  "users:suspend": "users.suspend", "users:unsuspend": "users.suspend", "users:clear-profile": "content.moderate", "users:dating-unlock": "users.suspend", "users:signout": "users.signout", "users:role": "users.role",
  "users:delete": "users.delete", "users:revoke-subscription": "billing.manage", "users:reveal": "users.pii", "users:bulk": "users.suspend", "users:export": "users.export",
  "users:staff-role": "staff.manage", "users:step-up": "dashboard.read",
  "creators:approve": "content.moderate", "creators:reject": "content.moderate", "blocks:remove": "content.moderate",
  "posts:remove": "content.moderate", "posts:restore": "content.moderate", "comments:delete": "content.moderate", "outings:cancel": "content.moderate",
  "events:delete": "listings.manage", "communities:feature": "listings.manage", "communities:unfeature": "listings.manage",
  "communities:official": "listings.manage", "communities:hide": "content.moderate", "communities:unhide": "content.moderate",
  "web-feeds:enable": "data.manage", "web-feeds:disable": "data.manage", "web-feeds:refresh": "data.manage",
  "web-posts:hide": "content.moderate", "web-posts:show": "content.moderate", "web-blocks:add": "content.moderate", "web-blocks:remove": "content.moderate",
  "jobs:run": "data.manage", "billing:refund": "billing.manage", "support:update": "support.manage", "support:reveal": "users.pii",
  "flags:set": "platform.manage", "flags:delete": "platform.manage", "announcements:create": "platform.manage", "announcements:end": "platform.manage",
  "incidents:open": "platform.manage", "incidents:update": "platform.manage",
};
/** Permission for /api/console/<mod>[/<id>[/<action>]]; unknown routes need OWNER (fail closed). */
export function consolePermission(method: string, mod: string, id?: string, action?: string): Permission {
  if (method === "GET") return CONSOLE_GET[mod] ?? "staff.manage";
  return CONSOLE_POST[`${mod}:${action ?? id ?? ""}`] ?? "staff.manage";
}

const V2_GET: Record<string, Permission> = {
  overview: "dashboard.read", events: "content.read", venues: "content.read", organizers: "content.read", communities: "content.read",
  reports: "reports.read", age: "content.read", payments: "billing.read", payouts: "billing.read", subscriptions: "billing.read",
  analytics: "platform.read", seo: "platform.read", categories: "content.read", config: "platform.read", audit: "audit.read",
};
const V2_POST: Record<string, Permission> = {
  events: "listings.manage", venues: "listings.manage", organizers: "listings.manage", communities: "listings.manage",
  reports: "reports.manage", age: "content.moderate", payouts: "billing.manage", categories: "platform.manage", config: "platform.manage",
};
export function adminV2Permission(method: string, mod: string): Permission {
  return (method === "GET" ? V2_GET[mod] : V2_POST[mod]) ?? "staff.manage";
}

/** Legacy POST /api/admin/action. */
export function legacyActionPermission(action: string, role?: string): Permission {
  if (action === "role") return role === "ADMIN" ? "staff.manage" : "users.role";
  if (action === "suspend" || action === "unsuspend") return "users.suspend";
  if (action === "resolve" || action === "dismiss") return "reports.manage";
  return "content.moderate";
}

/** Actions that need a fresh email code (step-up) on top of the session. */
export const STEP_UP: ReadonlySet<string> = new Set(["users:delete", "users:staff-role", "billing:refund", "users:bulk"]);
