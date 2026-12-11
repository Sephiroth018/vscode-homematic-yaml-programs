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

The language is TypeScript. Its rules are developed here until they move to `claude-instructions`
as the shared TypeScript part, which this file then imports.

**The TypeScript rules and the tooling are provisional.** Whenever one works badly or could be done
better, report it with the trade-off; the user decides. Never work around a rule silently.

## Toolchain and enforcement

Tools enforce every rule they can; a rule a tool could check belongs in its configuration, not in
this file.

- **What ships is `packages/extension`**, with `core` bundled in; its entry point is
  `src/index.ts`. `packages/core` holds all code that talks to the CCU and has no VS Code
  dependency. `scripts/` and `test-ccu/` are repository-only.
- **The tools the General part refers to:** Prettier formats, ESLint lints, Vitest tests with `vi`
  as the mocking library, `@vitest/coverage-v8` measures coverage with the thresholds in
  `vitest.config.ts`, and esbuild bundles. TypeScript only type-checks.
- **npm's own commands** (`npm install`, `npm uninstall`, `npm init -w`) are the ones "Hygiene"
  lets change files.
- **A package the root `tsconfig.json` doesn't reference isn't type-checked**, so the reference is
  added together with the package, and a package that imports another references it too.
- **TypeScript stays at 6.0** (`~6.0.3`) although 7 is stable, because `typescript-eslint` doesn't
  support 7 yet. This is an exception to "Latest stable version only"; it ends when
  `typescript-eslint` supports 7. `@types/node` isn't one: it follows the minimum Node version.
- **`@types/vscode` matches the minimum VS Code version**, the extension's `engines.vscode`, and
  is pinned with `~` so the code uses no API that version lacks. Both change together, by
  decision.
- **`@vscode/vsce` and `@vscode/test-electron` aren't installed yet**; each is added with what
  first needs it.
- **The extension is localized into English and German.** Every user-facing text outside the
  manifest goes through `l10n.t`, keyed by its English text. A key is a string literal, because
  the test that keeps the German complete extracts the keys from the source. A message is whole
  sentences with placeholders, never joined from fragments, so that German can order its words; a
  list of independent labels, such as a datapoint's description, may be joined by commas.

## TypeScript testing

- **Three test levels, each a Vitest project in `vitest.config.ts` and a folder of each package's
  `test/`:**
  - **Unit** (`test/unit/`): only our code is real; every boundary is a test double. The General
    rule "no real time, randomness, network" holds here in full.
  - **Integration** (`test/integration/`): one boundary is real, locally and deterministically:
    a server on the loopback interface, a temporary directory. No other network.
  - **End-to-end** (`test/e2e/`): the test CCU is real, running and seeded (see "Test CCU"), and
    later VS Code itself. A test leaves no state on the CCU that a second run would trip over,
    such as an open session.

  A test sits at the lowest level that can show its behaviour. The General part's testing rules still say "no network" for every test; that it applies to unit
  tests only belongs in `claude-instructions`.

- **Each level's folder mirrors `src/`:** a module's test has the module's path and name
  (`src/model/programModel.ts`, `test/unit/model/programModel.test.ts`). No test file is in
  `src/`. Moving or renaming a module moves its tests in the same commit. The one test of no
  module is the extension's `test/unit/l10n.test.ts`, which checks the translation files.
- **Test-only files are in `test/support/`**, shared by the levels: the typed builders, the
  fixture files and the test CCU's addresses.
- **A test reaches internals through what the module exports**, imported by relative path; a
  package's `index.ts` decides what other packages see.
- **Names:** the `describe` names the unit, the `test` the scenario and the expected result
  (`describe("parseProgram")` around `test("empty input returns no rules")`).
- **Test doubles are a library's own fake where it ships one, else Vitest's `vi`** (`vi.fn`,
  `vi.spyOn`, `vi.useFakeTimers`, `vi.stubGlobal`). A test that fakes timers restores them in
  `afterEach`. `vi.mock` of a whole module only at a boundary.
- **The VS Code API is a boundary:** no `vscode` module exists outside VS Code, so the
  extension's tests replace it with `vi.mock("vscode")` and the `vi.fn` members in
  `test/support/vscodeMock.ts`, which holds only what the extension uses.

## TypeScript naming

The linter's naming rule (`@typescript-eslint/naming-convention`) holds the casing. What it can't
check:

- **Files are `camelCase`**, named after what they export (`programModel.ts`). A file holds at most
  one class, which it's named after; the interface of its role and its types may sit with it.
- **No suffix that only says "type"** (`Type`, `Interface`).
- **`UPPER_SNAKE_CASE` only for a module-level literal fixed when the code is written**
  (`MAX_RETRIES`, `DEFAULT_PORT`), never for a computed value, an object built at runtime or a
  function.
- **`_` prefix only for a parameter deliberately ignored**, never for one that's used.
- **Properties are `camelCase` too, except a key that mirrors an external format**, which keeps
  that format's spelling (see "External names stay in their own world"). Such keys appear only in
  the modules that declare the format's types, named `*Wire.ts` (`jsonRpcWire.ts`), which map
  them to our model so no other code sees them.

## TypeScript conventions

What the tools enforce lives in `tsconfig.base.json` and `eslint.config.mjs`; this section holds
what needs judgment.

- **A package exports through its `index.ts`**, the only entry in its `package.json` `exports`, so
  nothing imports another package's inner modules. It's the package's only `index.ts`: folders
  inside a package have none, and modules there import each other directly. A module exports only
  what another module uses (see the helpers below for tests).
- **Functions and plain data by default; behaviour handed around as an object is a class.** A
  client, a transport, a scheduler or anything else with state or methods is a class, created with
  `new`; an interface for its role stays where other code receives it. Object literals are for
  data only (and test doubles): the model is plain objects, so it can be written to a file and
  read back.
- **A helper that uses an instance's state is a private method**, with JavaScript's `#`, not
  TypeScript's `private`. A helper that doesn't is a function the module doesn't export, tested
  through what the module exports; one that deserves tests of its own is its own module. Nothing
  is exported only for a test, except a constant the test would otherwise repeat.
- **Immutable by default:** `readonly` properties, `readonly T[]` and `ReadonlyMap` in signatures,
  `const` bindings.
- **No mutable module-level state, and boundaries are passed in:** the CCU client, the file system
  and the clock are interfaces handed to the code that uses them, never imported singletons. The
  one exception is the extension's entry point, which keeps the connection between `activate` and
  `deactivate`: VS Code gives them no other shared channel.
- **A choice is a discriminated union**, one member per case, with a literal `kind` property. A
  `switch` over it lists every member and has no `default` (the linter enforces both), so a new
  member is reported everywhere it has to be handled.
- **String literal unions, not enums.** Where the members are also needed at runtime (a schema, a
  validator), they're one `as const` array and the type is derived from it
  (`const TRIGGER_MODES = [...] as const`, `type TriggerMode = (typeof TRIGGER_MODES)[number]`),
  never a second list.
- **`unknown` at boundaries, never `any`:** what comes from outside (parsed YAML or JSON, a CCU
  response) is `unknown` until it's validated into a type.
- **`undefined` means absent.** A property that can be absent is optional (`name?: string`) and is
  left out, never set to `undefined`; `name: string | undefined` only where the key must be
  present. `null` only where an external format has it; `== null` checks for both.
- **No escape hatches** (`any`, an `as` cast, a non-null `!`, `@ts-expect-error`, an
  `eslint-disable` comment) without a narrow reason stated in a comment next to it. Narrow with a
  type guard or an assertion function rather than an `as` cast. `as const` and `satisfies` aren't
  escape hatches.
- **Async all the way:** `async` functions and `await`, not `.then` chains.
- **An expected failure is a return value, not an exception:** invalid input, an unknown channel
  or a refused login comes back as diagnostics or as a member of a discriminated union. `throw` is
  for a bug or a broken invariant, always with an `Error` object.
- **Doc comments are TSDoc and link symbols with `{@link}`**; `//` comments use the plain name.

## Test CCU

A non-production OpenCCU in a container (`test-ccu/`, Docker Desktop on Windows), with system
variables and CUxD devices but no radio hardware, so no HmIP or BidCos devices. `npm run ccu:up`
starts it, `npm run ccu:seed` fills it and `npm run ccu:down` stops it; `npm run ccu:cert` gives
its `https` a certificate from a test CA and `npm run ccu:cert:remove` its self-signed one back.
The container mounts nothing from a checkout, so any worktree can start and seed it, and removing
a worktree doesn't affect it.
`test-ccu/README.md` has the setup, the addresses and what the seed creates. It listens on `127.0.0.1` only, and CI doesn't
run it; the end-to-end tests use it.

- **Everything a test or a trial needs on the CCU goes into the seed** (`test-ccu/seed/`), never
  only into the running container, so an empty CCU can be rebuilt.
- **The seed only adds what is missing**, so it can run again on a CCU that's in use.
- **The two git-ignored files it needs are kept in the main checkout** (`test-ccu/.env` and the
  CUxD archive in `test-ccu/addons/`): `.worktreeinclude` copies them from there into every
  worktree Claude Code creates.

## HM Script

- **Its types and their `VarType()` numbers** (documented, eQ-3's "HM-Skript Teil 1:
  Sprachbeschreibung" V2.2, 6.1.1): 0 `var`, 1 `boolean`, 2 `integer`, 3 `real`, 4 `string`,
  5 `time`, 9 `object`, 10 `idarray`.
- **A datapoint that can't be read returns an empty string** from `Value()` and `LastValue()`
  (confirmed on the test CCU).

## Verification

`npm run check` runs what CI runs, in this order:

1. `npm run format:check`: Prettier reports no unformatted file (`npm run format` fixes them).
2. `npm run typecheck`: `tsc --build` reports no error.
3. `npm run lint`: ESLint reports nothing, warnings included.
4. `npm run test`: the unit and integration tests pass with coverage at or above the thresholds.

`npm run test:e2e` runs the end-to-end tests against the test CCU. A change that touches code they
cover runs them before it's marked ready, and its PR says so.

The manual checks run in the Extension Development Host ("Run Extension" in VS Code's Run and
Debug view), against the test CCU with a profile for each of its URLs. A change lists those that
its diff touches as a checklist in its PR:

- **Add profile:** without profiles, the CCU Profiles view offers "Add Profile"; adding one asks
  for its values, for an address without protocol which one, for an `https` URL whether to accept
  the certificate, and the view lists it.
  While disconnected, it then asks for the password and connects; while connected, it offers to.
- **Edit profile:** editing a profile from the view starts from its values and changes it in the
  setting; a new URL or username asks for the password on the next connect. Changing the connected
  profile, in the view or in `settings.json`, logs out and says so.
- **Remove profile:** removing the connected profile from the view asks first, logs out and
  removes it from the view and the setting.
- **Profiles view:** the view's items show the connection's state and offer connect or disconnect
  inline; a change to the setting in `settings.json` shows in the view at once.
- **Connect:** connecting to a profile without a stored password asks for it, connects, and the
  status bar shows the profile; the next connect doesn't ask.
- **Wrong password:** a wrong password reports the refused login with "Enter Password" and
  "Remove Password"; entering the right one connects and replaces the stored one.
- **Self-signed certificate:** the `https` URL is rejected with "Accept Self-Signed Certificate",
  which sets the profile to accept it and connects.
- **Trusted certificate:** after `npm run ccu:cert`, the `https` URL connects without accepting a
  self-signed certificate; `npm run ccu:cert:remove` afterwards.
- **Disconnect:** clicking the status bar item while connected logs out and shows it disconnected.
- **Lost session:** after `npm run ccu:down` while connected, the second failed renewal (within ten
  minutes) reports the lost connection and offers to reconnect. After
  `docker compose --file test-ccu/compose.yaml pause` and, after the first failed renewal,
  `unpause`, the session is kept.
- **Ended session:** after `npm run ccu:down` and `npm run ccu:up` while connected, refreshing the
  inventory reports the lost connection and offers to reconnect, and the Devices view says it's
  disconnected.
- **Devices view:** while disconnected, the view says so and offers to connect; while connecting,
  it says so. After a connect it lists the seeded CUxD devices, after a "Loading inventory" in the
  status bar, each with "Methods", collapsed, and "Channels", expanded, with its channels.
  Disconnecting clears it.
- **Datapoints:** expanding a channel shows "Methods", collapsed, and "Datapoints", expanded, with
  its datapoints at once, each with its value type, its range and unit where it has them, and
  "events" if it sends them: `LEVEL` of `Test dimmer:1` reads "real, 0 to 1, 100%, events",
  `STATE` of `Test switch:1` "boolean, events". On a CCU with HmIP or BidCos devices, a datapoint
  with a value list, such as `ERROR`, reads "value list (…)" with its names.
- **Methods:** a device's "Methods" lists `Channels(): idarray` and the others, a channel's
  `DPByHssDP(string name): object` and the others. Expanding `LEVEL` of `Test dimmer:1` shows
  `Value(): real`, `State(): real`, `State(real value)` reading "0 to 1, 100%", and "General",
  collapsed, with `LastValue(): real` and the others; `TIMER_STOP` of `Test timer:1` shows only
  `State(boolean value)`, reading "action".
- **Refresh inventory:** with a device, its channels, a channel and its methods expanded, the
  view's title action loads the inventory again; the view keeps its items meanwhile and what was
  expanded stays so. `Test timer`, renamed in the WebUI (and back afterwards), shows its new name,
  still expanded.
- **Failed load:** refreshing after `npm run ccu:down` reports the failure with "Retry", and the
  view keeps the inventory it had.
- **German:** `npm run extension:german`, from its second start on (the first registers the
  German Language Pack), shows the commands,
  the CCU Profiles and Devices views and their welcome texts, the Devices view's groups, a
  datapoint's description and that of its `State(value)`, the
  setting's descriptions, the status bar and the messages of adding a profile and of a failed
  connect in German.

## Versioning

Semantic versioning, with one version for the whole repository: the root `package.json` and every
package carry the same number. It stays `0.0.0` until the first release. How a release is made
(version bump, tag, changelog, publishing to the Marketplace) is not yet defined: it's decided in
the milestone that first publishes.
