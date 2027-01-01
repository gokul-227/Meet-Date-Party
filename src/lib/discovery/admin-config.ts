// Allow-listed PlatformSetting keys editable at /admin/config, each with a zod schema for its JSON value.
import { z } from "zod";
import { EVENT_NAMES, type EventName, type ThresholdKey } from "@/lib/slack-events";

export const SETTING_SCHEMAS = {
  "creator.platformFeePercent": z.number().min(0).max(100),
  "creator.minPayoutCents": z.number().int().min(0).max(10_000_000),
  "creator.requireManualApproval": z.boolean(),
  "moderation.blockedTerms": z.array(z.string().trim().min(1).max(80)).max(2000),
  "moderation.autoHideReportThreshold": z.number().int().min(0).max(1000),
  "photos.enabled": z.boolean(),
  "photos.safe": z.number().int().min(85).max(100),
  "photos.priority": z.number().int().min(90).max(100),
  "events.requireReview": z.boolean(),
  "venues.requireReview": z.boolean(),
  "seo.indexMinEvents": z.number().int().min(0).max(1000),
  "site.maintenanceBanner": z.string().max(300),
  "slack.eventsOff": z.array(z.enum(EVENT_NAMES as [EventName, ...EventName[]])).max(100),
  "slack.authFailureBurst": z.number().int().min(1).max(100_000),
  "slack.signupSpikePerHour": z.number().int().min(1).max(100_000),
  "slack.userMilestoneStep": z.number().int().min(1).max(10_000_000),
  "slack.errorBurst": z.number().int().min(1).max(100_000),
  "slack.aiFailureBurst": z.number().int().min(1).max(1000),
  "slack.queueBacklog": z.number().int().min(1).max(100_000),
  "slack.costWarnPercent": z.number().int().min(1).max(89),
  "slack.reportBacklog": z.number().int().min(1).max(100_000),
} as const satisfies Record<string, z.ZodType> & Record<ThresholdKey, z.ZodType>;
export type SettingKey = keyof typeof SETTING_SCHEMAS;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];
export const SETTING_HELP: Record<SettingKey, string> = {
  "creator.platformFeePercent": "Share of creator revenue kept by the platform (20% by default).",
  "creator.minPayoutCents": "Creators can ask for a payout from this amount. Never less than €10.",
  "creator.requireManualApproval": "Off by default: creators who passed the 18+ check are approved automatically and can post at once.",
  "moderation.blockedTerms": "Stopped in membership tiers and payout notes. A report that mentions one is marked in the staff channel.",
  "moderation.autoHideReportThreshold": "Content with this many open reports moves to the top of the queue, marked as priority. 0 switches it off.",
  "photos.enabled": "Check dating photos locally. Off keeps every upload in staff review.",
  "photos.safe": "A photo goes live at once when its harmless score is at least this high and the member has no reports, blocks or rejected photos. Everything else waits for staff.",
  "photos.priority": "Minimum explicit content score for priority staff review.",
  "events.requireReview": "Public events added by members wait in the review queue. Off by default: only 18+ events and public private parties wait.",
  "venues.requireReview": "Venues added by members wait in the review queue. On by default.",
  "seo.indexMinEvents": "City pages with fewer upcoming public events stay out of search engines.",
  "site.maintenanceBanner": "Short text at the top of every page, the same one as in Announcements. Leave it empty for none.",
  "slack.eventsOff": `Owner Slack alerts that are switched off, one event name per line. Events: ${EVENT_NAMES.join(", ")}.`,
  "slack.authFailureBurst": "Failed sign-in codes in 10 minutes before #security is told (default 20).",
  "slack.signupSpikePerHour": "Sign-ups in one hour before the growth channel is told (default 20). Single sign-ups are never posted.",
  "slack.userMilestoneStep": "Member-count milestone step for the growth channel (default every 100).",
  "slack.errorBurst": "Server errors in 10 minutes before #critical is paged (default 25).",
  "slack.aiFailureBurst": "Failed AI covers in one daily fill before an alert (default 5).",
  "slack.queueBacklog": "Imports or refresh runs waiting before an alert (default 5).",
  "slack.costWarnPercent": "Free-tier usage warning level in percent (default 70; 90 % always alerts).",
  "slack.reportBacklog": "Open reports before #mdp-moderation is told once a day (default 25).",
};

export function validateSetting(key: string, value: unknown) {
  if (!(key in SETTING_SCHEMAS)) return { ok: false as const, error: "This setting key is not allow-listed." };
  const r = SETTING_SCHEMAS[key as SettingKey].safeParse(value);
  return r.success ? { ok: true as const, value: r.data } : { ok: false as const, error: r.error.issues[0]?.message ?? "Invalid value." };
}
