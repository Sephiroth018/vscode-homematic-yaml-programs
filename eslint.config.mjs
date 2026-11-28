import js from "@eslint/js";
import json from "@eslint/json";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import importX from "eslint-plugin-import-x";
import nPlugin from "eslint-plugin-n";
import tseslint from "typescript-eslint";

const TS_FILES = ["**/*.ts"];
const TEST_FILES = ["**/*.test.ts"];
const JSONC_FILES = ["**/tsconfig.json", "**/tsconfig.*.json"];

export default defineConfig(
  globalIgnores(["**/dist/", "**/out/", "coverage/", ".claude/"]),

  {
    files: ["**/*.mjs"],
    extends: [js.configs.recommended, nPlugin.configs["flat/recommended-module"]],
  },

  {
    files: TS_FILES,
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      importX.flatConfigs.recommended,
      importX.flatConfigs.typescript,
      nPlugin.configs["flat/recommended-module"],
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "import-x/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", "parent", "sibling", "index", "type"],
          sortTypesGroup: true,
          "newlines-between": "never",
          alphabetize: { order: "asc", caseInsensitive: true },
        },
      ],
      "import-x/consistent-type-specifier-style": ["error", "prefer-top-level"],
      "import-x/no-cycle": "error",
      // It resolves the way Node does, not the way the bundler does; TypeScript and import-x/no-unresolved check this.
      "n/no-missing-import": "off",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "separate-type-imports" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true, allowBoolean: true }],
      "prefer-destructuring": "off",
      "@typescript-eslint/prefer-destructuring": ["error", { object: true, array: false }],
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "default", format: ["camelCase"], leadingUnderscore: "allow" },
        { selector: "variable", format: ["camelCase", "UPPER_CASE"], leadingUnderscore: "allow" },
        { selector: "typeLike", format: ["PascalCase"] },
        { selector: "import", format: ["camelCase", "PascalCase"] },
        // A quoted key is an external system's spelling.
        { selector: ["objectLiteralProperty", "typeProperty"], modifiers: ["requiresQuotes"], format: null },
      ],

      curly: ["error", "multi-line"],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "array-callback-return": ["error", { allowImplicit: false, checkForEach: false }],
      "default-case-last": "error",
      "no-unneeded-ternary": "error",
      "no-useless-return": "error",
      "no-return-assign": "error",
      "no-sequences": "error",
      "object-shorthand": ["error", "properties"],
    },
  },

  {
    files: TEST_FILES,
    extends: [vitest.configs.recommended],
    rules: {
      "vitest/consistent-test-it": ["error", { fn: "test", withinDescribe: "test" }],
      "vitest/max-nested-describe": ["error", { max: 2 }],
      "vitest/no-conditional-in-test": "error",
      "vitest/no-duplicate-hooks": "error",
      "vitest/no-test-return-statement": "error",
      "vitest/prefer-each": "error",
      "vitest/prefer-hooks-in-order": "error",
      "vitest/prefer-hooks-on-top": "error",
      "vitest/prefer-strict-equal": "error",
      "vitest/prefer-to-be": "error",
      "vitest/require-hook": "error",
      "vitest/require-top-level-describe": "error",
    },
  },

  {
    files: ["**/*.json"],
    ignores: ["package-lock.json", ...JSONC_FILES],
    language: "json/json",
    plugins: { json },
    extends: ["json/recommended"],
  },
  {
    files: JSONC_FILES,
    language: "json/jsonc",
    plugins: { json },
    extends: ["json/recommended"],
  },

  { linterOptions: { reportUnusedDisableDirectives: "error", reportUnusedInlineConfigs: "error" } },
);
