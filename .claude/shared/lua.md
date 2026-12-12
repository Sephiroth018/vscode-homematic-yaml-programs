# Lua

## Toolchain and enforcement

Tools enforce every rule they can; a rule a tool could check belongs in its configuration, not in this file.

- **StyLua is the formatter** and `stylua.toml` the single source of formatting rules: 2-space indents, double quotes,
  `line_endings = "Unix"` to match `.gitattributes`. The file sets them because StyLua's defaults (tabs) aren't the
  community's.
- **Lua has no CLI project or package commands**, so "Hygiene"'s exception for them doesn't apply.
- **EmmyLua is the type checker and linter**, run from the command line as `emmylua_check --warnings-as-errors` so its
  results don't depend on anyone's editor (without the flag, warnings don't fail it). `.emmyrc.json` holds the runtime
  version, the library definitions and the enabled diagnostics.
- **"Loads" in the "Definition of done" is `emmylua_check` passing**, the same run as the static checks, since Lua has
  no separate build. Loading in the host is a manual check where the project's "Verification" defines one.
- **The Lua version is the host's**, set in `.emmyrc.json`: an embedded Lua (a game's) is checked against that host's
  version and its API definitions, not a standalone Lua.
- **Tests, where a project has them, use busted.** Spec files are `<module>_spec.lua` in `spec/`, mirroring the source
  folders; a test reaches internals only through what the module returns. Names are busted's sentences:
  `describe("parse")` around `it("returns no entries for empty input")`.
- **Parameterized tests are a `for` over a table of cases around `it`**, each case's name part of the `it` sentence;
  busted has no construct of its own. The loop generates tests, so "no loops or conditionals", which is about a test's
  body, still holds.
- **Test doubles use luassert's spies, stubs and mocks**, which come with busted. They can replace any function or
  table, so no double is hand-written.
- **Coverage is measured by LuaCov**, run by `busted --coverage`. `.luacov` sets `include` to the project's own modules,
  since LuaCov otherwise counts busted and every other loaded library too, `includeuntestedfiles` so a module no test
  loads counts as uncovered, and `runreport` so the run writes the report. LuaCov has no threshold of its own: CI reads
  the report's `Total` line and fails below the threshold, which `ci.yml` holds.

## Lua naming

The usual Lua style, which the APIs of hosts that embed Lua follow too:

- **`snake_case`** for locals, functions, fields, parameters and module files (`config_loader.lua`, `load_config`,
  `is_enabled`).
- **`PascalCase`** only for `---@class` names (`ConfigLoader`), matching how type definitions name host types
  (`HostWindow`).
- **`UPPER_SNAKE_CASE`** for module-level constants that never change (`DEFAULT_CONFIG_PATH`).
- **`_` for a value deliberately ignored** (`for _, setting in pairs(...)`), a `_` prefix for an ignored parameter;
  never for a value that's used.
- **A module's table is named after what it is**, the same name as its file, and a `require` result is bound to that
  name (`local config_loader = require("config_loader")`).

## Lua conventions

- **`local` everything.** No globals, except what a host requires to be global.
- **A module is a file returning one table** (or one function), loaded with `require`; it changes no global state on
  load. The exception is an entry file the host loads to do that (registering event handlers). Functions only the module
  uses stay `local` to it.
- **Strictly typed: every function carries EmmyLua annotations** (`---@param`, `---@return`), local ones included, and
  `---@type` where a value's type can't be inferred. They're Lua's types, so the type checker can check callers; the
  `incomplete-signature-doc` diagnostic enforces them (a callback passed to a typed API is typed by it). The diagnostic
  is off by default, so `.emmyrc.json` enables it (`"diagnostics": { "enables": ["incomplete-signature-doc"] }`).
  Annotations are exempt from "Doc comments only where name and signature aren't enough"; prose descriptions still
  follow it.
- **Doc comments link a symbol as a code span in square brackets** (``[`config_loader.load_config`]``), which the
  language server resolves, so renames follow; plain `--` comments name it plainly.
- **A table shape is a `---@class`**, and the "Types say what things are" and "A choice is structure" rules apply to
  classes as they do to types.
- **A cast (`--[[@as T]]`) where the host's type definitions are looser or wrong** compared with its documented
  behavior, with a short comment naming the documented fact. Prefer one function that casts over casts at every call
  site; the "Project" part lists the known cases.
- **No other escape hatches** (`---@diagnostic disable`, a cast to silence a mismatch in our own code, `any`) without a
  narrow, stated reason. Where a project needs one, its "Project" part says where.
- **No mutable module-level state** unless the host requires it, documented under "Project".
- **`#` only on sequences.** Tables with other keys are counted explicitly.
- **`nil` means absent, `false` means no.** A field that can be either says which in its annotation.
- **`error` for broken invariants, never as control flow;** `pcall` only where the caller handles the failure, and never
  to hide one (see "Fail loud").
