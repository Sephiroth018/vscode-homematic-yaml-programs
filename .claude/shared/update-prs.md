# Update PRs

How an update of `.claude/shared/` is worked on when its PR arrives as a draft, or arrives ready and stays open.
Everything else follows `general.md`.

## Working on a draft update PR

- **The update PR's first commit replaces `.claude/shared/`**; the PR is a draft when its issue has a checklist of what
  the repository has to change besides.
- **Its issue is planned in a planning session**, and its checklist is its plan, unless an item leaves a decision open:
  then the issue gets a plan like any other issue's.
- **The worktree session works on the update workflow's branch.** The planning session fetches it
  (`git fetch origin <branch>:<branch>`) and starts the worktree session with it as `source_branch`, the branch the
  worktree's own branch is cut from; `branch_name` is `<issue>-<short-slug>` with the update issue's number, as for any
  PR. The worktree session pushes to the update workflow's branch (`git push origin HEAD:<branch>`), since the workflow
  finds the PR a later update supersedes by that branch's name.
- **The worktree session takes over the existing PR** instead of opening one, and renames itself to
  `PR #<nr>: <issue title>` with that PR's number.
- **It ticks a checklist item in the update issue** once the commit that does it is pushed, editing the description's
  live copy (see "Pull requests" in `general.md`). An item that names only other repositories it ticks without a commit,
  saying why in a comment on the update issue; a draft whose items all don't apply is still worked on in a worktree
  session, which marks it ready with the update commit alone.
- **Besides working through the checklist, it checks the Project part of `CLAUDE.md` against the changed rules**, since
  the checklist is written without knowing any repository's Project part: a line the changed rules make wrong or
  redundant is fixed in a further commit.
- **After the merge**, the planning session's clean-up also deletes the fetched branch (`git branch -d <branch>`).
- **Where a session can't start another one** (see "Sessions" in `general.md`), it branches off the fetched branch
  itself, and its clean-up after the merge deletes the fetched branch too.

## A ready update PR that stays open

- **Red CI keeps a ready update PR open**, since the auto-merge the update workflow turned on waits for green CI. No
  session watches the PR, so it's worked on when the user reports it.
- **Its issue is planned in a planning session**, like any other issue: it has no checklist that could be its plan.
- **Before anything is pushed, the worktree session turns auto-merge off** (`gh pr merge <nr> --disable-auto`) and
  returns the PR to draft (`gh pr ready <nr> --undo`), since it would otherwise merge on green CI without the user's
  go-ahead. From there the PR is worked on like a draft update PR.

## A superseded update PR

- **A later update supersedes an open update PR**, draft or ready: the update workflow closes the PR and its issue,
  deletes the branch, and carries the checklist over to the new issue, commenting "Superseded by" on both.
- **No event reaches the worktree session**, so it checks before each push and before merging that its PR is still open
  (`gh pr view <nr> --json state`); once it's closed, it stops and reports this to its planning session.
- **That planning session plans the new issue too** and keeps its own title.
- **The new PR's worktree session cherry-picks the superseded worktree session's commits** (not the update workflow's
  commit that replaces `.claude/shared/`) and rewords them to the new issue's number.
- **Before it starts the new PR's worktree session**, the planning session archives the superseded one and removes its
  worktree, since the app would reuse it. The superseded local branches stay for the cherry-pick and are deleted at the
  new PR's merge report; they're unmerged, so the planning session asks the user first (`git branch -D`).
- **Where a session can't start another one**, it fetches the new PR's branch, branches off it and cherry-picks its own
  commits as the new PR's worktree session would, and after the merge deletes the superseded branches as the planning
  session would.
