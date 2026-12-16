# C#

## Toolchain and enforcement

Tools enforce every rule they can; a rule a tool could check belongs in its configuration, not in this file.

- **SDK-style projects, built and tested with `dotnet`**, also for .NET Framework targets. Shared settings live in
  `Directory.Build.props`, package versions in `Directory.Packages.props` (central package management), the SDK version
  in `global.json`, and tools in `.config/dotnet-tools.json` (`dotnet tool restore`). `Directory.Build.props` sets
  `LangVersion` `latest`, `Nullable` `enable`, `TreatWarningsAsErrors` `true`, `AnalysisLevel` `latest-recommended` and
  `EnforceCodeStyleInBuild` `true`, since these make the build enforce the rules; anything else in it is the project's
  own.
- **"Builds" in the "Definition of done" is `dotnet build` passing**, with warnings as errors.
- **The CLI's project, solution and package commands** (`dotnet new`, `dotnet sln add`, `dotnet add package`) are the
  ones "Hygiene" lets change files.
- **Solution format:** keep a repository's existing one; new repositories use `.slnx`.
- **On old target frameworks, PolySharp** supplies the compile-time polyfills newer language features need.
- **`.editorconfig` is the single source of style, formatting and naming rules**, ReSharper's included (`resharper_*`
  keys). Inspection severities it can't express go in the team-shared ReSharper settings file
  `<solution name>.sln.DotSettings` (named so even for `.slnx`), created when the first one is needed. `.editorconfig`'s
  `end_of_line = lf` matches `.gitattributes`, so formatting checks see the same line endings on every machine.
- **`.editorconfig` holds `.claude/shared/csharp.editorconfig` as one unchanged block:** every rule for `*.cs` files
  that C# repositories share, the naming rules among them. Above it are the settings for all files (charset, line
  endings, indentation) and for other file types; below it are only the repository's own exceptions to its `*.cs` rules,
  since in an `.editorconfig` a later section wins. An update that changes `csharp.editorconfig` lists the copy in its
  issue's checklist (see "Hygiene"). The block has no markers: the session doing the copy finds the block by the
  previous `csharp.editorconfig`'s text, which the diff of the commit that replaces `.claude/shared/` shows.
- **ReSharper Command Line Tools** (`JetBrains.ReSharper.GlobalTools`, a local tool) apply the IDE's rules outside it.
  Both commands run as `dotnet jb …`, with
  `--disable-settings-layers="GlobalAll;GlobalPerProduct;SolutionPersonal;ProjectPersonal"`, locally and in CI, so only
  the shared layers apply and their results don't depend on anyone's IDE settings. Not `--no-buildin-settings`: it also
  drops the shared `.sln.DotSettings`.
  - **`jb cleanupcode` is the formatter**, with its default profile, `Built-in: Full Cleanup`, which applies code style
    such as expression bodies too, not only formatting. It cleans the whole solution unless `--include` names the
    changed files, separated by `;`. It has no check mode, so CI runs it and then `git diff --exit-code`.
  - **`jb inspectcode` is the linter**, with `--severity=WARNING`, since it reports suggestions too by default. Its
    documentation names no exit code for findings, so CI fails on a report that has results (SARIF by default), not on
    the exit code.

## C# testing

- **Tests use xUnit v3**; parameterized tests are `[Theory]`.
- **Each production project grants `InternalsVisibleTo` to its own test project only**, plus `DynamicProxyGenAssembly2`
  so NSubstitute can proxy internal types; never reach private members through reflection.
- **The mocking library is NSubstitute**, with `NSubstitute.Analyzers.CSharp` in every test project. Libraries ship
  fakes such as `FakeTimeProvider`, `FakeLogger` and `MockFileSystem`. A hand-written double only for a protected
  member, such as `HttpMessageHandler`'s `SendAsync`: NSubstitute's `Protected()` (since 6.0.0) isn't used, since it
  names the member by a string and wraps the real exception in a `TargetInvocationException`.
- **Test classes are `public sealed`**, since xUnit requires `public`. No internal type appears in their public
  signatures: a theory's parameters carry the values the test builds it from, and a test class creates what it needs in
  a private field instead of taking a fixture.
- **Coverage is measured by coverlet** (`coverlet.MTP`, in every test project). The threshold is set in the test
  project's `TestingPlatformCommandLineArguments`
  (`--coverlet --coverlet-include "[<Project>]*" --coverlet-threshold <percent>`), so every `dotnet test` run enforces
  it, CI's included. coverlet.MTP works only on Microsoft.Testing.Platform, which xUnit v3 doesn't use under
  `dotnet test` by default: `global.json` enables it with `"test": { "runner": "Microsoft.Testing.Platform" }` (.NET 10
  SDK and later).
- **Names:** `MethodName_Scenario_ExpectedResult` (`Parse_EmptyInput_ReturnsNoEntries`), in a class named after the unit
  under test.
- **Layout:** one `<Project>.Tests` project per production project, folders mirroring it. Integration tests spanning
  several projects go in `<Solution>.IntegrationTests`.

## C# conventions

- **`internal` by default**; a type is `public` only when another assembly compiles against it, discovers it by
  reflection or generates code for it (a test framework, ASP.NET Core's controllers), or when such a type's public
  signature exposes it. Visibility follows the design, never decides it. Public classes stay unsealed, test classes
  excepted: the user's preference, which no analyzer enforces.
- **Immutable by default:** records for data, `init` and `readonly` where possible, and read-only collection interfaces
  (`IReadOnlyList<T>`, `IReadOnlyDictionary<TKey, TValue>`) in signatures; unless a framework requires mutable types (a
  tracked entity, a view model), documented under "Project".
- **A thing that passes through states gets one type per state** when the states differ in their fields or in what can
  be done with the thing; a status that changes neither stays a field. The types derive from the thing's base: an order
  that is first a draft and then placed is an order base with a draft order and a placed order. Once types of more than
  one thing share a state, that state also gets an interface they implement, so a list of placed things is typed by what
  "placed" guarantees. The exception is a framework or persisted format that keeps one type across the change (an ORM's
  tracked entity), documented under "Project".
- **Generics where only a member's type varies**, never its name or meaning. Where members are added, use a base type.
- **A type owns what's about itself**: its shape, its comparison, how it's written out. Code that handles many types
  knows only their common base.
- **No escape hatches** (null-forgiving `!`, `#nullable disable`, `dynamic`, reflection) without a narrow, stated
  reason. Where a project needs one (e.g. reflection for a host's private members), its "Project" part says where.
- **No mutable static state** unless a host framework requires it, documented under "Project".
- **Enums stored by number have explicit values**, so reordering members can't change stored data. Enums stored by name
  don't need them.
- **`string.Empty`, not `""`**, except where C# requires a constant (patterns, `const`, attribute arguments). No
  analyzer enforces it.
- **Async all the way:** no `.Result` or `.Wait()`, no `async void` outside event handlers.
- **Extension methods only for types we don't own**, never to avoid putting a method in the right class.
- **XML docs link symbols with `<see cref="..."/>`**; `//` comments, where no cref can be written, use the plain name.
