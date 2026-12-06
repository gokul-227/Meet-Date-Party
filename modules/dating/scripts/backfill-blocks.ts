// One-off: mirror existing blocks between the dating DB and the main "UserBlock" table, both directions.
// Needs DATABASE_URL (dating) and UNIFIED_DATABASE_URL (main). Safe to re-run; see migrations/005_shared_blocks.sql.
import { backfillSharedBlocks, closeUnifiedPool, unifiedEnabled } from "../src/server/unified.ts";
import { pool } from "../src/server/db.ts";
if (!unifiedEnabled()) throw new Error("UNIFIED_DATABASE_URL is required");
console.log("Synced blocks for", await backfillSharedBlocks(), "linked accounts");
await closeUnifiedPool();
await pool.end();
