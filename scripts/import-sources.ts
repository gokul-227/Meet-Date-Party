// CLI for the aggregation engine.
//   npx tsx scripts/import-sources.ts --seed-sources
//   npx tsx scripts/import-sources.ts --run <source-key> [--param key=value ...]
// --param values are parsed as JSON when possible (numbers, booleans, arrays), else kept as strings.
import { db } from "@/lib/db";
import { seedSources } from "@/lib/aggregation/registry";
import { jsonLog, runSourceNow } from "@/lib/aggregation/pipeline";

function parseParams(args: string[]) {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== "--param") continue;
    const kv = args[++i] ?? "";
    const eq = kv.indexOf("=");
    if (eq < 1) throw new Error(`Bad --param "${kv}" (expected key=value).`);
    const k = kv.slice(0, eq), v = kv.slice(eq + 1);
    try {
      out[k] = JSON.parse(v);
    } catch {
      out[k] = v.includes(",") && k === "categories" ? v.split(",") : v;
    }
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--seed-sources")) {
    jsonLog("info", "seeded data sources", { sources: await seedSources() });
  }
  const runIdx = args.indexOf("--run");
  if (runIdx >= 0) {
    const key = args[runIdx + 1];
    if (!key) throw new Error("--run needs a source key.");
    const res = await runSourceNow(key, parseParams(args));
    if (!res) throw new Error(`Source ${key} is locked by another run.`);
    jsonLog(res.status === "FAILED" ? "error" : "info", "cli import result", res);
    if (res.status === "FAILED") process.exitCode = 1;
  }
  if (!args.includes("--seed-sources") && runIdx < 0) console.log("Usage: npx tsx scripts/import-sources.ts --seed-sources | --run <key> [--param k=v]");
}

main()
  .catch((e) => {
    jsonLog("error", "cli failed", { error: (e as Error).message });
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
