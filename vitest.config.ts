import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    environment: "node",
    // Database suites share a schema, including global cleanup and retention jobs.
    fileParallelism: false,
    restoreMocks: true,
  },
});
