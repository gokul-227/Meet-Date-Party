// Allow-listed PlatformSetting keys editable at /admin/config, each with a zod schema for its JSON value.
import { z } from "zod";

export const SETTING_SCHEMAS = {
  "creator.platformFeePercent": z.number().min(0).max(100),
  "creator.minPayoutCents": z.number().int().min(0).max(10_000_000),
  "creator.requireManualApproval": z.boolean(),
  "moderation.blockedTerms": z.array(z.string().trim().min(1).max(80)).max(2000),
  "moderation.autoHideReportThreshold": z.number().int().min(0).max(1000),
  "events.requireReview": z.boolean(),
  "venues.requireReview": z.boolean(),
  "seo.indexMinEvents": z.number().int().min(0).max(1000),
  "site.maintenanceBanner": z.string().max(300),
} as const;
export type SettingKey = keyof typeof SETTING_SCHEMAS;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];
export const SETTING_HELP: Record<SettingKey, string> = {
  "creator.platformFeePercent": "Share of creator revenue kept by the platform (20% by default).",
  "creator.minPayoutCents": "Creators can ask for a payout from this amount. Never less than €10.",
  "creator.requireManualApproval": "Off by default: creators who passed the 18+ check are approved automatically and can post at once.",
  "moderation.blockedTerms": "Stopped in membership tiers and payout notes. A report that mentions one is marked in the staff channel.",
  "moderation.autoHideReportThreshold": "Content with this many open reports moves to the top of the queue, marked as priority. 0 switches it off.",
  "events.requireReview": "Public events added by members wait in the review queue. Off by default: only 18+ events and public private parties wait.",
  "venues.requireReview": "Venues added by members wait in the review queue. On by default.",
  "seo.indexMinEvents": "City pages with fewer upcoming public events stay out of search engines.",
  "site.maintenanceBanner": "Short text at the top of every page, the same one as in Announcements. Leave it empty for none.",
};

export function validateSetting(key: string, value: unknown) {
  if (!(key in SETTING_SCHEMAS)) return { ok: false as const, error: "This setting key is not allow-listed." };
  const r = SETTING_SCHEMAS[key as SettingKey].safeParse(value);
  return r.success ? { ok: true as const, value: r.data } : { ok: false as const, error: r.error.issues[0]?.message ?? "Invalid value." };
}
