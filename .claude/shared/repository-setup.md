# Repository setup

What's needed once per repository. No `CLAUDE.md` imports this file: read it when setting up a repository or copying the
shared files by hand.

## New repository setup

Before the rest of the workflow applies:

1. **First commit, directly on `main` and without an issue** (`chore: set up repository`, with a body line
   `Shared instructions: <short sha>` naming the fetched commit of `claude-instructions`): `CLAUDE.md` with the title
   line `# CLAUDE.md — <repository name>`, the import `@.claude/shared/general.md`, the import of the repository's
   language file only (`@.claude/shared/<language>.md`), then `# Project` with a Project part as "The Project part" in
   `general.md` describes; the shared files' copy in `.claude/shared/` (see "Copying the shared files by hand"), the
   stack's standard `.gitignore`, a `.gitattributes` fixing line endings to LF on every machine (`* text=auto eol=lf`,
   CRLF only for `.cmd`/`.bat`), a README with the project goal and the AI disclaimer, the LICENSE (MIT unless the
   project says otherwise) and the initial project skeleton.
2. **Create the GitHub repository** (name and visibility decided with the user) and push.
3. **Repository settings:** merge commits only (no squash or rebase merging), default merge message from the PR title
   and description, head branches deleted automatically after merging, auto-merge allowed.
4. **Ruleset on `main`:** changes only through PRs, signed commits required, no force pushes or deletion, and the CI
   checks required once CI exists (see step 6).
5. **Labels:** delete `good first issue`, `help wanted`, `accessibility` and `invalid`; add `chore` (build, tooling,
   dependencies), `refactor` (restructuring without behavior change) and `research` (finding out how something works
   before building on it). Work that is only about tests gets `enhancement` or `chore`.
6. **CI isn't part of the first commit**: it comes later, in an issue and PR of its own once there's something to build
   or check, and after that merge the ruleset of step 4 gains its checks as required. It's a GitHub Actions workflow,
   `.github/workflows/ci.yml`, running on pushes to `main` and on PRs, but not on drafts: every job has
   `if: ${{ !github.event.pull_request.draft }}`, and the `pull_request` trigger has
   `types: [opened, synchronize, reopened, ready_for_review]`.
7. **No Dependabot or other scheduled workflows**: they use up Actions minutes even on an abandoned repository.
8. **Register the repository in `claude-instructions`** with an issue there: its update workflow's list gets the
   repository, and the user adds it to the workflow's token.

## Copying the shared files by hand

For a new repository's first copy, and for an update `claude-instructions` opened no PR for:
`git fetch https://github.com/Sephiroth018/claude-instructions main`, then `git rm -r -q .claude/shared` (not the first
time) and `git read-tree --prefix=.claude/shared -u FETCH_HEAD:shared`. The first copy is part of the repository's first
commit; an update gets its own commit (see "Hygiene" in `general.md`).

An update by hand then does what the workflow's issue would have listed, in further commits: where its language part
requires a file of `.claude/shared/` to be copied elsewhere, it copies each changed one, and carries out the items under
`## Consuming repositories` in the description of every `claude-instructions` PR merged between the commit the last
update named (or, before any update, the first commit's body line) and the fetched one
(`git log --first-parent --oneline <last>..FETCH_HEAD` names their merge commits).
