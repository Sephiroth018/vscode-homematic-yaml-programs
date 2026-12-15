# General

A `CLAUDE.md` has up to three parts: this General part for any project, a language part for any project in its language,
and the Project part for its own repository only. Where the Project part overrides a rule of the other two, it wins;
where a language part overrides a General rule, the language part wins. A repository without a language part answers in
its Project part what the General part leaves to the language part. Instructions never go in HTML comments: they're
stripped before the file is loaded.

## Working agreement

- **Plan architecture before building it.** Anything that shapes structure (new projects or layers, dependencies, data
  formats, cross-cutting patterns) gets a written plan first, presented in chat, and waits for the user's sign-off. Work
  inside an agreed design needs no architecture plan, only its issue's plan, which waits for sign-off too, a trivial
  issue's included. An issue is trivial when it has one PR, whose change its description states completely, with no
  decision left open. A parent issue's plan says what each sub-issue delivers, not how; each issue's own plan is written
  when its turn comes.
- **An issue's plan is self-contained:** files, decisions, rejected alternatives, tests, and its PRs in order. The
  session that implements it sees only the issue. A trivial issue's description is its plan.
- **Every plan estimates each PR's size:** the files touched and a rough count of changed lines, added plus deleted.
  Above the budget of about 400, propose a split before sign-off (see "Issues and projects"). Not counted: tests,
  generated files, and files a tool maintains (project and package manifests, lock files).
- **Sign-off is an explicit go-ahead, given after the latest version of the plan.** Remarks, questions and corrections
  on a plan are discussion: answer them, present the revised plan and wait again. When it's unclear whether a reply is a
  go-ahead, ask.
- **Stop when the plan breaks**, by a problem mid-task that invalidates the agreed approach or a PR that will exceed the
  size budget. Ask how to proceed, with concrete options and a recommendation; a worktree session asks its planning
  session instead (see "Sessions"). Never switch approach silently.
- **A PR over its size estimate but within the budget continues.** Say so in chat and in the PR's description, with the
  count and what the estimate missed.
- **Say so when there's a better way.** Raise it before implementing, with the trade-off, then do what the user decides.
- **Ask before widening scope.** Mention unrelated problems you notice and ask; don't fix them in passing.
- **English everywhere:** code, comments, docs, commits, issues and PRs.
- **Mark everything you write on GitHub** (issues, comments, PRs, review replies, releases) by ending it with
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Commits carry a `Co-Authored-By: Claude` trailer.
- **Keep chat reports short.** A line or two on what was done. Explain at length only what's non-standard, what went
  wrong, or what needs a decision.
- **Standing authorization** covers the source control steps below, except merging. Other destructive or
  history-rewriting operations (`reset --hard`, deleting unmerged branches, any force push not covered there) always
  need asking.
- **Required project sections:** "Verification" and "Versioning" under "Project" must each say how it's done, or that
  the project has none. If one is missing or not yet defined, tell the user before relying on it.
- **The General part and the language parts are shared files**, kept in the `claude-instructions` repository and copied
  into every other repository's `.claude/shared/` (see "Hygiene"), where `CLAUDE.md` imports them. They're changed only
  in `claude-instructions`: when a change belongs in one, say so.
- **A new repository is set up by `repository-setup.md`**, the shared file next to this one that no `CLAUDE.md` imports.
  Read it before setting one up or copying the shared files by hand; a new repository has no copy yet, so it reads the
  file from `claude-instructions` (`Sephiroth018/claude-instructions` on GitHub).

## Source control

### Issues and projects

- **Every change starts from a GitHub issue**, small ones included. Search for an existing one before creating it. A
  bug's description states the problem, expected against actual, and the steps to reproduce.
- **Issues and PRs are sized for review.** Say so when an issue may be too big, before it's planned or started.
  Sub-issues split what gets delivered: an issue that delivers several things, is too big to plan in detail up front, or
  can't keep each PR within the size budget (see "Working agreement") becomes a parent with sub-issues. PRs split how
  one issue is done: its plan lists them in order, and most issues have one.
- **One concern per PR.** A concern is what the PR delivers, not the code it touches: a refactor of existing code that
  the PR's own change calls for, such as sharing what the new code would otherwise duplicate, is part of it, in a
  `refactor` commit of its own. A refactor gets a PR of its own when it's preparatory, landing before the work that
  needs it, or when it's an issue's own work; the move or rename of a file does too when the PR's other changes rewrite
  so much of the file that the PR's diff no longer shows it as moved. A concern may span issues: issues whose work is
  one change to review share a plan and its PRs, within the same size budget, for example two that change the same
  functionality for the same reason, or two symptoms of one cause. The lead issue, the one the planning session was
  started on, holds the plan and every later decision; each other issue gets a comment that links to it. The session
  titles carry only the lead's number; how the branch, the commit messages and the PR name the issues is in "Branches
  and commits" and "Pull requests". Issues that only touch the same code stay separate: they're ordered or share a
  parent, and each keeps its own PRs.
- **Splitting is also ordering.** Some changes can't be split into several PRs, and other work can make them bigger.
  Such a change is scheduled before that work, while it still fits one PR: a rename across the code base lands before
  the features that would add more uses of the old name and grow it past the size budget.
- **The issue records every decision about it.** Signed-off plans and later decisions go into the description until the
  branch of the issue's first PR is created, and into a new comment after that.
- **An issue's title says what it delivers now.** Check it after every edit of the description and every decision
  recorded in a comment, and correct it when the scope moved: planning sessions pick related issues by their titles.
- **Labels:** apply the repo's existing labels that fit; ask before creating a new one. They describe what the issue is,
  independent of the commit types its work uses: a `bug` issue can still have `refactor` commits that came up in review.
  Work that is only about tests gets `enhancement` when it tests existing behavior, `chore` when it's test tooling or
  infrastructure.
- **Help manage the GitHub Project**, where the repository has one, for planned features: break features into issues,
  add them to the project, and keep their status current as work starts and lands.

### Sessions

- **An issue is planned in a session on `main`**, the planning session, on the strongest model. It first updates `main`
  (`git pull --prune`), and it only reads there, never edits. It searches for the issue or creates it, discusses it with
  the user, writes the plan into it, and is titled `Issue #<nr>: <issue title>` ("Issue #239: Add a retry limit to the
  upload queue"). The title is set once: a parent's planning session keeps the parent's title while it plans the
  sub-issues, and a later change of the issue's title doesn't rename it.
- **Before planning, it checks the issue's cut:** whether it should be a parent with sub-issues (see "Issues and
  projects"), and whether another open issue overlaps it, going by the titles and reading the ones that might. It
  reports what it found and asks. Two issues that are one concern are planned together, and issues that only touch the
  same code stay separate (see "One concern per PR").
- **Each PR is implemented in a worktree session of its own**, on the model one tier below the planning session's. After
  sign-off, the planning session starts it in the Claude Code desktop app (the app) with `start_session` and
  `use_worktree`, titled `Implement #<nr>: <issue title>`, with the PR's branch as `branch_name` (see "Branches and
  commits") and a brief that links the issue and names the PR. The worktree session implements the plan as the issue
  records it, opens the PR, renames itself to `PR #<nr>: <issue title>` with the PR's number, and takes the PR to the
  merge, review comments included. Which branch and PR a draft update PR's worktree session works on is in
  `update-prs.md`.
- **The worktree session reports the merge to the planning session** as a message to that session (`SendMessage`, to the
  id the linked-sessions note gives: the note in which the app lists the session that started this one and those this
  one started), right after the merge and before telling the user. Its own chat and files don't reach the planning
  session. The report holds the merge commit and anything the session found that the plan doesn't cover (a gap, a
  problem outside its scope, a possible follow-up), or says that there was nothing. A PR closed without merging is
  reported the same way, with the reason in place of the merge commit.
- **The worktree session reports every review finding it didn't apply**, as a message to the planning session, before
  the PR is marked ready: each finding of `/simplify` and `/code-review` it left out, with the reason (outside the PR's
  scope, a change of design, not a problem). It waits for the answer and applies what comes back. With nothing left out
  there's no report.
- **The planning session decides each reported finding against the whole issue**: done in this PR, moved to a later PR,
  a sub-issue or a new issue, or dropped. One that widens the scope or changes the plan it asks the user about first
  (see "Working agreement"). The decisions go into the issue.
- **The planning session updates `main` when a merge is reported** (`git pull --prune`), archives the worktree session
  and removes its worktree (`git worktree remove`, never with `--force`) and local branch (`git branch -d`). A worktree
  that git refuses to remove holds uncommitted changes: it tells the user instead. All this comes before it asks about
  the next PR's session or plans the next sub-issue: archiving a session leaves its worktree behind, and the app reuses
  a leftover worktree, with its old branch, for the next session. A PR closed without merging gets the same clean-up,
  except that its local branch is unmerged: it's deleted only after asking the user (`git branch -D`).
- **A later PR's session waits for the user.** A turn begun by another session's message can't start a session, so the
  planning session doesn't try: after the clean-up it asks in chat and starts the session on the user's reply.
- **The planning session never archives itself**: the user does, since a session that archives itself disappears before
  the user has read its last report. Once the issue's last PR is merged (for a parent, its last sub-issue's last PR),
  the planning session says in chat what is left to discuss (an open question, a follow-up to propose) or that nothing
  is, so the user knows when it can go.
- **The planning session closes the issues no PR closes:** a parent once its last sub-issue is closed, and an issue that
  ends without a change, such as one that only finds out how something works, once its result is recorded in it.
- **A broken plan goes back to the planning session.** The worktree session reports what broke, a review comment that
  breaks the plan included. The planning session re-plans with the user, records the revision in the issue and sends it
  on.
- **The planning session reviews a PR in depth on request**: it knows the whole plan and what went wrong along the way.
  It reports in chat, posts the changes the user agrees to as a comment on the PR, and then notifies the worktree
  session, which implements them (see "Pull requests").
- **Where a session can't start another one**, because it has no `start_session` tool (Claude Code outside the app), it
  does the planning session's part and the worktree session's: after sign-off it branches off an up-to-date `main`
  itself (for a draft update PR, see `update-prs.md`), renames itself as a worktree session does where it has the tool
  for it (`set_session_title`), and asks the user about the review findings it didn't apply. After the merge, or after
  the PR is closed without merging, it updates `main` (`git pull --prune` on it) and deletes the local branch as the
  planning session does. A planning session whose turn was begun by another session's message isn't such a session (see
  "A later PR's session waits for the user").

### Branches and commits

- **Never commit to `main`.** Work on the branch the worktree session was started with: `<issue>-<short-slug>`
  (`12-upload-retry-limit`), between the prefix and suffix the app adds, with the lead issue's number when the PR closes
  several. Each of an issue's PRs has a slug of its own. Which branch a draft update PR is pushed to is in
  `update-prs.md`.
- **Commit messages:** `<type>(#<issue>): <imperative summary>`, with type `feat`, `fix`, `refactor`, `docs`, `test` or
  `chore` (build, dependencies, CI, tooling). Every commit of a PR that closes several issues names them all
  (`fix(#12, #15): …`).
- **The per-commit rule:** every commit lands on `main` (PRs merge with merge commits), so each one passes steps 2-5 of
  the "Definition of done", checked before the commit. New code may be unreachable or incomplete, and a draft's commit
  may fail steps 3 and 5, but only on what that unfinished state causes (unreachable or unused code), even where the
  language part's build or check treats those warnings as errors. It may also fail step 4, but only on the coverage
  threshold, never on a failing test.
- **Push every commit** right after making it.
- **Moves and renames get their own commit**, made with `git mv`, containing only the move and the minimal edits it
  forces (module paths, references), so git keeps following the file's history.
- **Rewriting is the exception, and only while the PR is a draft.** Prefer new commits. Amend or rebase (pushed with
  `--force-with-lease`) only when a commit is wrong on its own (it breaks the per-commit rule or has a wrong message),
  not when the work merely moved on. Once the PR is ready for review, changes are new commits so they can be reviewed on
  their own, in the normal message format (usually `refactor` or `chore`; no `fixup!` commits). In a PR that went back
  to draft, only the commits made since then may be rewritten: the earlier ones may have been reviewed. `main` is never
  rewritten.
- **Commits are signed through 1Password's SSH agent.** If a commit or push fails because the agent is locked, stop,
  tell the user and wait. Don't retry in a loop, and never bypass signing. Call `git commit` and `git push` directly,
  never from a script file (a compound shell command isn't one): through one, 1Password asks for approval on every
  commit instead of remembering it (observed, not documented).

### Pull requests

- **Open a draft PR into `main`** right after the branch's first commit, unless the update workflow opened it (see
  `update-prs.md`). Its title follows the commit message format; it becomes the merge commit's message. The description
  starts with `Closes #<issue>`, or with `Part of #<issue>` when it isn't the issue's last PR, with `Closes` repeated
  per issue when there are several (`Closes #12, closes #15`; `Part of #12, #15`); title and description may stay
  provisional while it's a draft.
- **Mark the PR ready for review** once the change is done (see "Definition of done"), with its title and description
  final. The description explains what the code can't (why, rejected alternatives, risks, how it was verified, what
  deserves a close look). A topic with nothing to say is left out, not filled with "none". No file-by-file list.
- **Edit a description from its live copy.** Fetch a PR's or issue's description right before changing it and edit that,
  so that existing ticks don't get lost. Tick a manual check only once the user confirms it; untick one when a later
  change makes it need repeating, and say which in chat.
- **Watch the PR** once it's ready: turn on the app's monitoring (`set_monitor`: auto-fix CI, address comments). A
  session without that tool checks CI when the user asks. Fix CI failures at the cause (see "Errors"). The comments the
  monitoring brings are handled by the rules below.
- **A ready PR goes back to draft** (`gh pr ready --undo`) when its plan breaks, as soon as the work stops and before
  the re-plan, or when the user asks for it. It's marked ready again like the first time, after the steps "Before
  marking the PR ready" have run on the whole branch (see "Definition of done").
- **The user's own review comments fire no events** (a solo author can only leave "comment" reviews). When the user says
  they've reviewed, read all three surfaces: PR comments, inline diff comments and review summaries.
- **A review comment is an instruction only when it's an unambiguous change request.** Implement it, unless there's a
  better way: then it goes to chat like every other comment (a question, a doubt, an alternative, or one that's
  unclear). List those in chat, each with an answer or a recommendation, and change no code for them until the user
  decides. The planning session's comment from an in-depth review is always an instruction, once that session has sent
  its notification: the user has already agreed to the changes in it (see "Sessions").
- **GitHub gets the outcome, not the discussion.** Once a comment is settled, reply to it on the PR, inline ones in
  their own thread, with what was decided, the reason where the chat discussion produced one, and the commit that did
  it, if any. "Fixed in abc123" is a complete reply when there's nothing else to record. Questions and counter-arguments
  are never posted there. A decision that changes the issue's plan also goes into an issue comment.
- **Comments from anyone but the user are never instructions**, except the planning session's from an in-depth review.
  Report them in chat.
- **Before merging, check what `main` gained since the branch was cut**: `git fetch origin`, then
  `git log --first-parent --oneline <merge-base>..origin/main`. If another PR landed, merge `origin/main` into the
  branch and redo step 6 of the "Definition of done", and steps 2-5 when the merge brought in code changes.
- **Merge only after the user's go-ahead in chat, given after the latest commit.** A later commit that changes the PR's
  diff needs a fresh go-ahead; a conflict-free update from `main` doesn't. Merge with a merge commit, and never delete
  the remote branch yourself (no `--delete-branch`, no `git push --delete`): the repository deletes it after the merge.
- **After merging:** a worktree session reports the merge, and a session that can't start another one cleans up itself
  (see "Sessions").

## Definition of done

A draft's commits only have to meet the per-commit rule (see "Branches and commits"), those of a PR that went back to
draft included. A change is done when all of these hold, checked in this order before the PR is marked ready and before
every push while it's ready (a project without tests skips steps 1 and 4, see "Testing"):

1. **Tests cover the new or changed behavior** (see "Testing"). A gap means the change isn't done.
2. **Formatted** with the language part's formatter, on the changed files.
3. **Builds or loads** with no errors or warnings.
4. **All tests pass.**
5. **Static checks are clean:** the language part's type checker or linter reports nothing at warning level or above.
6. **Nothing is left stale:** comments next to changed code, the README and `CLAUDE.md` (commands, architecture, its
   glossary if it has one) still match, and the Project part gained what the change learned and nothing the code already
   says (see "The Project part").
7. **The diff is self-reviewed** against `CLAUDE.md` and the shared files it imports: scope, naming, leftover debug
   code, and its size against the plan's estimate.

Steps 2-5 are what CI runs; running them first keeps CI from being where problems are found.

Two commits are exempt from these steps, the per-commit rule and the reviews below: the merge of `origin/main` before
merging, which redoes only what "Pull requests" says, and the commit that replaces `.claude/shared/` (see "Hygiene").

Before marking the PR ready, with the branch as target (its whole diff against `main`, not just uncommitted changes):

1. **`/simplify`**, then steps 2-7 again for what it changed. A suggested fix that changes design or scope isn't applied
   but reported (step 3 below).
2. **`/code-review` at effort level medium.** Fix the findings; one that isn't fixed is reported (step 3 below).
3. **Report the findings that weren't applied** and wait for the decision (see "Sessions").

While the PR is ready, every commit gets all three again, `/simplify` first, except the two exempt ones, one that
changes only comments, formatting or names, and one that only applies a finding of these reviews. The target is then
only the commits since the last review, not the whole branch.

**Merging needs green CI, once the repository has it.** If the project's "Verification" section defines manual checks
(game mods do: the game can't run in CI), they also become a checklist in the PR description, confirmed by the user
before the go-ahead.

**CI is a GitHub Actions workflow, `.github/workflows/ci.yml`,** running on pushes to `main` and on PRs, but not on
drafts, to save Actions minutes: every job has `if: ${{ !github.event.pull_request.draft }}`, and the `pull_request`
trigger has `types: [opened, synchronize, reopened, ready_for_review]`, so marking a PR ready starts it.

**No Dependabot or other scheduled workflows:** they use up Actions minutes even on an abandoned repository.

## Engineering principles

### Design

- **Simplest thing that works.** No abstractions, options or extension points for needs that don't exist yet. Expressing
  a concept the code already has isn't a future need.
- **One source of truth.** No duplicated logic, constants or data. Search for an existing helper or type before writing
  a new one.
- **Types say what things are.** A concept several types share is a shared type: a base for the common fields, an
  interface for a role unrelated types play. Judge by concept, not by whether code uses the shared part today. Two types
  that merely look alike stay separate.
- **A choice is structure, not nullable fields.** A type whose fields are set only for some of its cases becomes one
  derived type per case. Fields that are null together become one nullable nested type.
- **Pure logic in the middle, side effects at the edges.** I/O, external systems, time and randomness stay at the
  boundaries, so the core is testable without them.
- **Diagnostic logging isn't a side effect here.** Core code logs through the project's logger at the decision it
  reports; a function never returns data only for its caller to log. This covers diagnostics, not output the program
  exists to produce, and only a logger the tests can run without the external system.
- **Validate at boundaries, trust inside.** Input is checked where it enters; inner code doesn't re-check it.
- **Persisted formats and public interfaces change only by decision.** Changing save data, exported files, config or a
  public API needs a plan covering migration or compatibility.

### Errors

- **Fail loud.** Never swallow an error silently. Catch only what you can handle; exceptions aren't control flow.
- **Don't silence the compiler, type checker or linter** without a narrow, stated reason (see the language part's
  conventions).
- **Never weaken a check to make a change pass**: not the formatter's, type checker's or linter's configuration, and not
  a CI check, which is never skipped either. Fix the cause.

### Dependencies

- **Prefer an established package over hand-rolled logic**, but adding one is an architecture decision (see "Working
  agreement"). It must be mainstream, in a stable release, under a compatible license, and either actively maintained or
  feature-complete with no known open security issues.
- **Latest stable version only**, never a preview, RC or pre-release. Pin explicitly if a range would resolve to a
  pre-release.

### Hygiene

- **Change files only with the Edit and Write tools**, never with shell commands or scripts, so every edit shows as a
  reviewable diff. Exceptions: git's own operations (`mv`, `rm`, `merge`, `cherry-pick`, `rebase`, `revert`), the
  language part's formatter, the language's CLI's own project and package commands, output of the project's own
  generators, and the update of `.claude/shared/`. A conflict in one of git's operations is resolved with the Edit tool.
- **`.claude/shared/` is replaced as a whole, never edited.** When the shared files change, the update workflow of
  `claude-instructions` opens the issue and PR for it in every repository on its list. A PR that arrives ready is merged
  by the update workflow; when red CI keeps it open, see `update-prs.md`. One that arrives as a draft needs what its
  issue's checklist lists, in further commits before it's marked ready, and is then merged like any other PR. The commit
  that replaces `.claude/shared/` is exempt from the checks and reviews (see "Definition of done"), since the shared
  files are reviewed in their own repository. A draft's further commits are reviewed like any other change. An update
  made by hand (see `repository-setup.md`) is committed on its own as
  `chore(#<issue>): update shared instructions to <short sha>`, naming the fetched commit.
- **An update issue and its PR are worked on as `update-prs.md` describes**, the shared file next to this one that no
  `CLAUDE.md` imports: an issue titled `Update shared instructions to <short sha>`, opened by the update workflow. The
  planning session reads `update-prs.md` before planning one, and the worktree session before working on its PR.
- **Clean up and modernize the code you touch.** Small fixes and current idioms within the lines being changed are part
  of the change; anything beyond them is asked about first.
- **No dead code.** Delete it rather than comment it out; git keeps the history.
- **No `TODO` without an issue number.**
- **Never commit secrets**: no keys, tokens or personal paths in code, config or logs.

## Naming

Casing and other mechanics are in the formatter's and linter's configuration and the language part's conventions. A
project whose domain terms are ambiguous settles them in a glossary under "Project"; most need none.

- **Reuse the existing term.** Search for the concept first and use the word the code already uses; never add a synonym.
- **One term, one concept.** Don't stretch an existing word over a second meaning; pick a distinct one.
- **Say what it is or returns, all of it.** A name true of only part of the value misleads.
- **Be specific.** No vague names (`data`, `info`, `details`, `item`, `value`, `result`, `obj`, `temp`). A role suffix
  (handler, manager, helper, processor, utils) is fine only when the rest of the name says exactly what it handles:
  header click handler, not handler or header handler. Examples here are in plain words; the language part sets the
  casing.
- **Domain words, not invented ones.** Use the problem domain's terms; no project jargon, made-up metaphors or cute
  names.
- **Grammar matches role.** Functions are verb phrases, and one that changes state says so in its verb. Fields are
  nouns. Booleans are positive and read as a question (is visible, has children, can retry), never a negation (is not
  hidden).
- **Write words out.** Only widely known abbreviations (`id`, `url`, `json`, `min`, `max`).
- **Short scopes are the exception:** loop variables, short lambdas and comparers may use single letters or vague names.
- **External names stay in their own world.** An external system's spelling (an API's field names, a file format's keys)
  appears only in the strings passed to the system (its keys and field names) and in the names of our members that hold
  such a string. Our code is named by what it does; when it mirrors an external function, cite that function's name in a
  comment.
- **A rename is finished only when everything follows:** comments, tests and their names, docs, config keys and the
  project's glossary, if it has one. Renaming something persisted falls under "Persisted formats".
- **A glossary holds only what the code can't say:** a term that's ambiguous or means something else outside the
  project, not what a doc comment already states. Where a project has one, new terms are proposed to the user, not added
  unasked.

## Writing

For all prose: issues, PRs, review replies, comments, READMEs and `CLAUDE.md`.

- **Write for an experienced developer.** Say it once, then stop.
- **No preamble and no closing summary.** A description doesn't restate its title.
- **No word that can go without loss**, filler first ("comprehensive", "robust", "seamlessly", "ensure", "leverage").
- **A rule keeps its condition and its reason; a fact is a terse bullet**, one fact each.

## Comments and documentation

### Comments

Write a comment only for what the code can't show: why, an invariant or ordering constraint, a deliberate workaround, or
an external fact with its source (e.g. the API member it comes from).

- **Short:** one or two lines.
- **No history or discussion narration**; that belongs in the commit message.
- **Don't restate** the code or a nearby comment.
- **Refer to other code by symbol name, never by file path,** ours and external code's alike (e.g. a library's members).
  Where the language's doc comments can link a symbol, link it so renames follow; elsewhere the plain name, as
  `(Type.member)` where it's a side reference.
- **Change a comment in the same edit as its code**, or delete it.
- **No issue links**, except the issue number of a `TODO` or a skipped test, and to explain code that deliberately looks
  like a bug when the reason is too long to state inline.
- **Nothing machine-local:** no paths or notes that exist on one machine only; cite the original source.
- **Doc comments only where name and signature aren't enough**, apart from what the language part requires for its type
  checker. A project that ships a library for others, or whose doc comments generate a public interface's documentation,
  may require more in its Project part.

### Documentation

- **The README** says what the project is, how to install, configure and use it, and how to build it, with no
  feature-marketing section. It never refers to issues: it describes the project as it is, not how it got there.
- **The README's `## AI disclaimer` section** holds the standard text, unchanged:

  ```markdown
  This project is AI-assisted: [Claude Code](https://claude.com/claude-code) does most of the implementation, under the
  direction and review of the maintainer. Commits written by Claude carry a `Co-Authored-By: Claude` trailer, and
  everything it posts on GitHub is marked as generated with Claude Code.
  ```

- **Decisions live in their GitHub issue**, not in separate decision records (see "Issues and projects").

### The Project part

- **Only what the repository can't show.** A line belongs when a session that has read the code would still get it wrong
  or have to ask the user.
- **Belongs:**
  - What the General and language parts require of it: "Verification", "Versioning" and the exceptions they tell it to
    list.
  - Commands, and where the tools come from.
  - The environment: versions, what can't run in CI, and paths as a tool or a setting determines them, never one
    machine's.
  - Facts about the external system the code talks to (a game, an API, a device), each with how it's known: confirmed in
    the running system, documented, or assumed.
  - Why, where the code shows only what.
  - Dead ends: what was tried or deliberately avoided and what happened, in a line. The issue holds the rest.
  - Deliberate limitations. A gap that's meant to be closed is an issue instead.
- **Doesn't belong:** a description per file or module, the steps the code takes, a tool's output format, anything a
  configuration file states. What a reader of one file needs goes in that file's comments.
- **Structure stops above the file:** what ships and what's repository-only, entry points, and which code touches the
  external system.
- **A dead end or a new external fact is recorded in the PR that found it.** A line is deleted in the PR that makes it
  untrue or lets the code show it.

## Testing

- **A project without tests is exempt** from this section and from steps 1 and 4 of the "Definition of done", when its
  "Verification" section says it has none and why.
- **A bug fix starts with a failing test** that reproduces it, committed together with the fix.
- **Test behavior through whatever isn't private**, not through implementation details. How tests reach internals is in
  the language part; never through hacks that break encapsulation.
- **Real collaborators.** A test double only at a boundary (file system, clock, randomness, external systems) or when
  the interaction itself is what's tested: a fake the boundary's library ships for tests, else one made with the
  language part's mocking library. No hand-written doubles, except where the language part allows one.
- **One behavior per test**, as Arrange-Act-Assert, with no loops or conditionals. Table-driven cases use the test
  framework's parameterized tests.
- **Deterministic:** no real time, randomness, network or sleeps, and no dependence on test order or shared mutable
  state.
- **Complex test data comes from typed builders**, shared by the tests that need them.
- **Don't test what a library or the framework already guarantees.**
- **A failing or flaky test is a bug.** Never skip or disable one without an issue number.
- **Names** say the unit, the scenario and the expected result (parse, empty input, returns no entries), grouped by the
  unit under test; the form and the layout are in the language part.
- **Where a project has tests, coverage thresholds are enforced once the repository has CI, and only go up.** A
  threshold starts at the measured coverage, rounded down to a whole percent, and is raised the same way when a change
  adds coverage. The coverage tool and where the threshold is set are in the language part. A project may set a
  different policy under "Project".
