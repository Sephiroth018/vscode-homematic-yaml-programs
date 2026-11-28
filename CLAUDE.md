# CLAUDE.md — vscode-homematic-yaml-programs

Two parts: **General** applies to any project, **Project** to this one only; where it overrides a
General rule, it wins. Instructions never go in HTML comments; they're stripped before this file is
loaded.

@.claude/shared/general.md

# Project

A VS Code extension for editing the programs of a Homematic CCU as YAML files, with a language
server that validates them against the CCU's devices, channels, system variables and programs. The
YAML files in Git are the source of truth; the CCU is the deploy target.

**The target platform is OpenCCU**, with all its capabilities. Other CCUs (CCU3, debmatic) are
supported only as far as they have the same capabilities; nothing is restricted or adapted for
them.

**The README is bilingual**, English and German, overriding "English everywhere" for that file
only: the main audience is the German-speaking Homematic forum.

The language is TypeScript. The shared files have no TypeScript part yet: its rules are developed
here, in this Project part, as the project takes shape, and only then moved to
`claude-instructions` as its TypeScript part, which this file then imports.

**The TypeScript rules and the tooling are provisional.** Whenever one works badly or could be done
better, report it with the trade-off; the user decides. Never work around a rule silently.

## Toolchain and enforcement

Tools enforce every rule they can; a rule a tool could check belongs in its configuration, not in
this file.

- **An npm workspaces monorepo:** packages live in `packages/*`, and all tooling, its configuration
  and the `package-lock.json` are at the root. Node 24 or later.
- **npm's own commands** (`npm install`, `npm uninstall`, `npm init -w`) are the ones "Hygiene"
  lets change files. Dependencies are `^` ranges of the latest stable release.
- **TypeScript is the type checker only** (`tsc --build`, nothing emitted). `tsconfig.base.json`
  holds the compiler options every package extends; the root `tsconfig.json` covers the root's own
  configuration files and references each package.
- **TypeScript stays at 6.0** (`~6.0.3`) although 7 is stable, because `typescript-eslint` doesn't
  support 7 yet. This is the one exception to "Latest stable version only"; it ends when
  `typescript-eslint` supports 7.
- **Prettier is the formatter** and `.prettierrc.json` the single source of formatting rules. It
  formats every file type it knows, Markdown, JSON and YAML included.
- **ESLint is the linter**, configured in `eslint.config.mjs` and run with `--max-warnings 0`:
  `typescript-eslint`'s strict and stylistic type-checked presets, `eslint-plugin-import-x` (import
  order, cycles), `eslint-plugin-n` (Node), `@vitest/eslint-plugin` (tests) and `@eslint/json`.
- **Vitest is the test framework**, configured in `vitest.config.ts`.
- **esbuild is the bundler**, `@vscode/vsce` packages the extension and `@vscode/test-electron`
  runs tests inside VS Code. None is installed yet: each is added with the package that needs it.
- **CI (GitHub Actions) is strict:** it runs `npm run check`'s four steps, each of which must pass
  (see "Verification").

## TypeScript testing

- **Tests are `*.test.ts` files next to the module they test**, named after it
  (`programModel.ts`, `programModel.test.ts`). A test reaches internals through what the module
  exports; a package's `index.ts` decides what other packages see.
- **`test`, never `it`**, inside one top-level `describe` per unit under test, nested at most two
  deep. Parameterized tests are `test.each`.
- **Names:** the `describe` names the unit, the `test` the scenario and the expected result
  (`describe("parseProgram")` around `test("empty input returns no rules")`).
- **Test doubles are a library's own fake where it ships one, else Vitest's `vi`** (`vi.fn`,
  `vi.spyOn`, `vi.useFakeTimers`, `vi.stubGlobal`). The configuration restores mocks and stubs
  after each test; a test that fakes timers restores them in `afterEach`. `vi.mock` of a whole
  module only at a boundary.
- **Coverage is measured by `@vitest/coverage-v8`.** The thresholds are set in `vitest.config.ts`,
  so every `npm run test` enforces them, CI's included.

## TypeScript naming

The linter's naming rule enforces the casing; the rest needs judgment.

- **`camelCase`** for variables, functions, parameters, properties and files (`programModel.ts`).
- **`PascalCase`** for types, interfaces, classes and type parameters. No `I` prefix, and no
  suffix that only says "type" (`Type`, `Interface`).
- **`UPPER_SNAKE_CASE`** for module-level constants that never change.
- **`_` prefix for a parameter deliberately ignored**; never for a value that's used.
- **A quoted property key is an external system's spelling** and is exempt from the casing rule
  (see "External names stay in their own world").

## TypeScript conventions

What the tools enforce lives in `tsconfig.base.json` and `eslint.config.mjs`; this section holds
what needs judgment.

- **Named exports only.** A default export only where a tool requires one (a configuration file).
- **A package exports through its `index.ts`**; nothing imports another package's inner modules.
  Inside a package, a module exports only what another module or its test uses.
- **Immutable by default:** `readonly` properties, `readonly T[]` and `ReadonlyMap` in signatures,
  `const` bindings.
- **A choice is a discriminated union**, one member per case, with a literal `kind` property; a
  `switch` over it lists every member and has no `default`, so adding a member is a compile error.
- **String literal unions, not enums**; `erasableSyntaxOnly` rules out enums, namespaces and
  parameter properties.
- **`unknown` at boundaries, never `any`:** what comes from outside (parsed YAML or JSON, a CCU
  response) is `unknown` until it's validated into a type.
- **`undefined` means absent.** `null` only where an external format has it; `== null` checks for
  both.
- **No escape hatches** (`any`, an `as` cast, a non-null `!`, `@ts-expect-error`, an
  `eslint-disable` comment) without a narrow reason stated in a comment next to it. `as const` and
  `satisfies` aren't escape hatches. `@ts-ignore` is never used.
- **Async all the way:** `async` functions and `await`, not `.then` chains.
- **A failure that callers tell apart is its own `Error` subclass.**
- **Doc comments are TSDoc and link symbols with `{@link}`**; `//` comments use the plain name.

## Verification

`npm run check` runs what CI runs, in this order:

1. `npm run format:check`: Prettier reports no unformatted file (`npm run format` fixes them).
2. `npm run typecheck`: `tsc --build` reports no error.
3. `npm run lint`: ESLint reports nothing, warnings included.
4. `npm run test`: all tests pass with coverage at or above the thresholds.

There are no manual checks yet. They're defined here once the extension can run in VS Code.

## Versioning

Semantic versioning, with one version for the whole repository: the root `package.json` and every
package carry the same number. It stays `0.0.0` until the first release. How a release is made
(version bump, tag, changelog, publishing to the Marketplace) is not yet defined: it's decided in
the milestone that first publishes, so tell the user before relying on it.
