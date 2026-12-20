// Reads one allow-listed setting (Configuration in the staff console). A value that does not fit its schema, and a
// setting nobody has changed, give the fallback.
import { db } from "@/lib/db";
import { SETTING_SCHEMAS, type SettingKey } from "@/lib/discovery/admin-config";
import type { z } from "zod";

export async function setting<K extends SettingKey>(key: K, fallback: z.infer<(typeof SETTING_SCHEMAS)[K]>): Promise<z.infer<(typeof SETTING_SCHEMAS)[K]>> {
  const row = await db.platformSetting.findUnique({ where: { key } });
  const parsed = row ? SETTING_SCHEMAS[key].safeParse(row.value) : null;
  return parsed?.success ? (parsed.data as z.infer<(typeof SETTING_SCHEMAS)[K]>) : fallback;
}
