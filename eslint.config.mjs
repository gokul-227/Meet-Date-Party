import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
export default defineConfig([
  ...next,
  ...ts,
  // This preserved React Router client is mounted client-only beneath Next's
  // shared shell. Its navigation/images are authenticated, uncached domain UI,
  // and dynamic DTOs retain the source application's validated API boundary.
  {
    files: ["src/components/dating/**/*.{ts,tsx}", "tests/e2e/merged.spec.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: ["src/components/dating/dating-app.tsx"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "modules/dating/**",
    ".local/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
