import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// A hex colour that is not one of the allowed third-party brand colours.
const HEX = "/#(?!(25[dD]366|0084[fF][fF]|1877[fF]2|00[cC]6[fF][fF]|0[fF]5[aA]47|0[aA]4133)\\b)[0-9a-fA-F]{6}\\b/";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Storefront colours come from the theme tokens in src/app/globals.css
  // (bg-canvas, text-ink, bg-brand, text-accent …) so each category can switch palette.
  // Third-party brand colours (WhatsApp, Messenger, Facebook) are allowed.
  {
    files: ["src/features/**/*.tsx", "src/shared/**/*.tsx", "src/app/**/*.tsx"],
    ignores: ["src/features/admin/**", "src/app/admin/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Literal[value=${HEX}], TemplateElement[value.raw=${HEX}]`,
          message:
            "Use a theme token (bg-canvas, text-ink, border-line, bg-brand, text-accent …) instead of a hex colour. See the colour system in src/app/globals.css.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Old local build copies (.next-offline etc.) and throwaway scripts, not source:
    ".next-*/**",
    "scratch/**",
  ]),
]);

export default eslintConfig;
