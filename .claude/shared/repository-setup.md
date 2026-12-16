# Repository setup

What's needed once per repository.

## New repository setup

Before the rest of the workflow applies:

1. **First commit, directly on `main` and without an issue** (`chore: set up repository`, with a body line
   `Shared instructions: <short sha>` naming the fetched commit of `claude-instructions`): `CLAUDE.md` with the title
   line `# CLAUDE.md — <repository name>`, the import `@.claude/shared/general.md`, the import of the repository's
   language file only (`@.claude/shared/<language>.md`) if it has one (for a repository without one, see the intro of
   `general.md`), then `# Project` with a Project part as "The Project part" in `general.md` describes; the shared
   files' copy in `.claude/shared/` (see "Copying the shared files by hand"), the first copy of each file of
   `.claude/shared/` the language part requires the repository to copy, the stack's standard `.gitignore`, a
   `.gitattributes` fixing line endings to LF on every machine (`* text=auto eol=lf`, CRLF only for `.cmd`/`.bat`), a
   README with the project goal and the AI disclaimer, the LICENSE (MIT unless the project says otherwise) and the
   initial project skeleton.
2. **Create the GitHub repository** (name and visibility decided with the user) and push.
3. **Repository settings:** merge commits only (no squash or rebase merging), default merge message from the PR title
   and description, head branches deleted automatically after merging, auto-merge allowed.
4. **Ruleset on `main`:** changes only through PRs, signed commits required, no force pushes or deletion, and the CI
   checks required once CI exists (see step 6).
5. **Labels:** delete `good first issue`, `help wanted`, `accessibility` and `invalid`; add `chore` (build, tooling,
   dependencies), `refactor` (restructuring without behavior change) and `research` (finding out how something works
   before building on it). Which label test-only work gets is in "Labels" in `general.md`.
6. **CI isn't part of the first commit**: it comes later, in an issue and PR of its own once the repository has code
   beyond the skeleton, and after that merge the ruleset of step 4 gains its checks as required. Its shape is in
   "Definition of done" in `general.md`.
7. **No Dependabot or other scheduled workflows** (see "Definition of done" in `general.md`).
8. **Register the repository in `claude-instructions`** with an issue there: its update workflow's list gets the
   repository, and the user adds it to the workflow's token. The workflow opens updates only for merges after that
   registration, so once it's merged, a repository whose copy is older than `main`'s `shared/` is updated by hand (see
   "Copying the shared files by hand"), which carries out the items of the merges in between.

## Copying the shared files by hand

For a new repository's first copy, and for an update `claude-instructions` opened no PR for:
`git fetch https://github.com/Sephiroth018/claude-instructions main`, then `git rm -r -q .claude/shared` (not the first
time) and `git read-tree --prefix=.claude/shared -u FETCH_HEAD:shared`. The first copy is part of the repository's first
commit; an update gets its own commit (see "Hygiene" in `general.md`).

An update by hand then does what the update issue would have listed, in further commits: where its language part
requires a file of `.claude/shared/` to be copied elsewhere, it copies each changed one, and carries out the items under
`## Consuming repositories` in the description of every `claude-instructions` PR merged between the commit the last
update named (or, before any update, the first commit's body line) and the fetched one
(`git log --first-parent <last>..FETCH_HEAD` shows each description as the body of the PR's merge commit). It also
checks the Project part against the changed rules, as a draft update PR does (see `update-prs.md`).
