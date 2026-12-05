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
  "creator.platformFeePercent": "Platform fee on creator revenue, percent (default 20).",
  "creator.minPayoutCents": "Minimum payout request in cents.",
  "creator.requireManualApproval": "Require manual creator approval. Off (default): creators who passed the 18+ check are approved automatically and their posts publish immediately.",
  "moderation.blockedTerms": "JSON array of blocked words or phrases used by the abuse screen.",
  "moderation.autoHideReportThreshold": "Open reports before content is flagged for priority review (0 = off).",
  "events.requireReview": "New user-submitted events go to the review queue.",
  "venues.requireReview": "New venue submissions go to the review queue.",
  "seo.indexMinEvents": "Upcoming public events a city needs before its page is indexable.",
  "site.maintenanceBanner": "Optional banner text.",
};

export function validateSetting(key: string, value: unknown) {
  if (!(key in SETTING_SCHEMAS)) return { ok: false as const, error: "This setting key is not allow-listed." };
  const r = SETTING_SCHEMAS[key as SettingKey].safeParse(value);
  return r.success ? { ok: true as const, value: r.data } : { ok: false as const, error: r.error.issues[0]?.message ?? "Invalid value." };
}
