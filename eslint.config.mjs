import js from "@eslint/js";
import json from "@eslint/json";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import importX from "eslint-plugin-import-x";
import nPlugin from "eslint-plugin-n";
import tseslint from "typescript-eslint";

const TS_FILES = ["**/*.ts"];
const CONFIG_FILES = ["*.config.ts", "*.config.mjs"];
// The modules that declare an external format's types, and their tests.
const WIRE_FILES = ["packages/*/src/**/*Wire.ts", "packages/*/test/**/*Wire.test.ts"];

const NAMING_CONVENTION = [
  { selector: "default", format: ["camelCase"] },
  { selector: "variable", modifiers: ["const", "global"], format: ["camelCase", "UPPER_CASE"] },
  { selector: "parameter", format: ["camelCase"], leadingUnderscore: "allow" },
  { selector: "typeLike", format: ["PascalCase"] },
  { selector: "interface", format: ["PascalCase"], custom: { regex: "^I[A-Z]", match: false } },
  { selector: "import", format: ["camelCase", "PascalCase"] },
  // A key that needs quotes, such as an HTTP header's name, can't be camelCase.
  { selector: ["objectLiteralProperty", "typeProperty"], modifiers: ["requiresQuotes"], format: null },
];

export default defineConfig(
  globalIgnores(["**/dist/", "**/out/", "**/coverage/", "**/.vscode-test/", ".claude/", "package-lock.json"]),

  {
    files: [...TS_FILES, "**/*.mjs"],
    extends: [
      js.configs.recommended,
      importX.flatConfigs.recommended,
      importX.flatConfigs.typescript,
      nPlugin.configs["flat/recommended-module"],
    ],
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
      "import-x/no-cycle": ["error", { ignoreExternal: true }],
      "import-x/no-default-export": "error",
      // Both report a package's default export that has the same members as its named exports, which is how
      // ESLint plugins are imported.
      "import-x/no-named-as-default": "off",
      "import-x/no-named-as-default-member": "off",

      curly: ["error", "multi-line"],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "array-callback-return": "error",
      "default-case-last": "error",
      "no-unneeded-ternary": "error",
      "no-useless-return": "error",
      "no-return-assign": "error",
      "no-sequences": "error",
      "object-shorthand": ["error", "properties"],
    },
  },
  // A tool's configuration file has to export its configuration as the default.
  {
    files: CONFIG_FILES,
    rules: { "import-x/no-default-export": "off" },
  },

  {
    files: TS_FILES,
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // TypeScript checks these itself, and it resolves imports the way the bundler does, not the way Node does.
      "import-x/default": "off",
      "import-x/namespace": "off",
      "import-x/no-unresolved": "off",
      "n/no-missing-import": "off",

      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/prefer-destructuring": ["error", { object: true, array: false }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true, allowBoolean: true }],
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { allowDefaultCaseForExhaustiveSwitch: false }],
      "@typescript-eslint/naming-convention": ["error", ...NAMING_CONVENTION],
    },
  },
  // There, a property mirrors an external format's key, which keeps its spelling.
  {
    files: WIRE_FILES,
    rules: {
      "@typescript-eslint/naming-convention": [
        "error",
        ...NAMING_CONVENTION,
        { selector: ["objectLiteralProperty", "typeProperty"], format: null },
      ],
    },
  },

  // Tests and tooling run on the development Node (the root package's engines), not a package's.
  {
    files: ["packages/*/test/**/*.ts", "scripts/*.ts", ...CONFIG_FILES],
    settings: { n: { version: ">=24.10.0" } },
  },
  {
    files: ["**/*.test.ts"],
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
    language: "json/json",
    plugins: { json },
    extends: ["json/recommended"],
  },
  {
    files: ["**/tsconfig.json", "**/tsconfig.*.json", ".vscode/*.json"],
    language: "json/jsonc",
  },

  { linterOptions: { reportUnusedDisableDirectives: "error", reportUnusedInlineConfigs: "error" } },
);
