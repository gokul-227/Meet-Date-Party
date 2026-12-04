// Content hashing for incremental updates: a record is created, updated or unchanged per (source, externalId).
import { createHash } from "node:crypto";

function stable(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v as object)
        .sort()
        .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
        .map((k) => [k, stable((v as Record<string, unknown>)[k])]),
    );
  return v;
}

export const contentHash = (record: unknown) => createHash("sha256").update(JSON.stringify(stable(record))).digest("hex");

export type Change = "created" | "updated" | "unchanged";
/** entityMissing: the SourceRecord exists but its entity was deleted, so the record must be recreated. */
export function classifyChange(existingHash: string | null | undefined, nextHash: string, entityMissing = false): Change {
  if (!existingHash || entityMissing) return "created";
  return existingHash === nextHash ? "unchanged" : "updated";
}
