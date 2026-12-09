import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Design handoff prototype files (not production code):
    "design_handoff_grovr/**",
    "DesignUi/**",
    // The Expo app is a separate project; these web (Next.js) rules don't fit it
    "mobile/**",
  ]),
]);

export default eslintConfig;
