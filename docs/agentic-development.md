# Agentic development

How the owner, an orchestrator and coding agents ship work in this repository.
The aim is to build in parallel, integrate one change at a time, and spend the
owner's attention only on decisions. `AGENTS.md` wins if this page disagrees.

## Roles

| Role         | Does                                                                                   | Doesn't                           |
| ------------ | -------------------------------------------------------------------------------------- | --------------------------------- |
| Owner        | Sets priorities, settles product and policy questions, approves designs and merges     | Coordinate agents                 |
| Orchestrator | Splits milestones into packages, dispatches agents, opens PRs, merges, watches deploys | Guess at open decisions           |
| Implementer  | Builds one package in one worktree, test first                                         | Merge, deploy, or widen the scope |
| Reviewer     | Checks the diff against the package and the code around it                             | Edit code                         |

## Where things are written down

| Source               | Holds                                                     |
| -------------------- | --------------------------------------------------------- |
| `AGENTS.md`          | Rules every agent follows                                 |
| `docs/ux-backlog.md` | Every open item, its status and settled decisions         |
| Orchestration brief  | Packages, file lists, known traps, dependencies and order |
| Package spec         | The approved design for one large package                 |
| Pull request         | What changed, why, and how it was tested                  |

The brief and specs live in `docs/superpowers/specs/`, which Git ignores. They
exist on one machine and aren't copied into worktrees, so give agents absolute
paths. The orchestrator starts with the newest `*-orchestration-brief.md` there
and tracks progress in `docs/superpowers/progress.md`.
Record lasting decisions in the backlog.

## From milestone to production

1. **Plan.** A milestone is an outcome, such as an editable curriculum. Split it
   into packages that can each ship alone. List each one's files and migrations,
   then set the merge order.
2. **Decide.** Ask the owner open questions in one batch, each with a recommended
   answer. Large packages also need an approved design. Start any package that
   isn't waiting on an answer.
3. **Dispatch.** Give each agent its goal, acceptance points, allowed files,
   relevant decisions and what is out of scope.
4. **Build.** The agent writes a failing test, makes it pass, then runs
   `pnpm test:all`, lint and type checks. It reports the results, including
   anything it couldn't verify.
5. **Review and test together.** The orchestrator scans for internal names, then
   pushes and opens a draft PR. CI runs the full suite while a separate agent
   reviews the diff. The implementer fixes both sets of findings in one pass.
6. **Prepare to ship.** When the package is next in line, update it from `main`,
   set the migration number, update the backlog and push. Mark the PR ready and
   ask the owner to approve the merge if CI passes.
7. **Merge.** Once approved and green, run `gh pr merge --merge`.
8. **Verify.** Merging migrates the production database and deploys to Vercel.
   Watch the run finish, then check the live app and database before the next
   merge. After each wave, review the combined result.

One approval can cover several queued PRs, merged one at a time in the agreed
order. It ends if a deploy fails. Ask again for any PR whose code changes after
approval, beyond a clean update from `main`, its migration number and the backlog.

## Working in parallel

- Use one worktree, branch and agent per package, started from `origin/main`. Keep
  worktrees outside the main checkout so its tests and lint don't scan them.
- Run packages together only if their file lists don't overlap. Split work by
  files, not by topic.
- Run `pnpm install --frozen-lockfile` in each new worktree.
- Research, design and review can always overlap with building.

Some things must stay one at a time:

| Shared resource                    | Rule                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| Local browser tests                | One worktree at a time, because the port is fixed at 3100. CI runs have no such limit     |
| Local PostgreSQL integration tests | One worktree at a time, or a separate server for each, because they share a database role |
| Migration numbers                  | The orchestrator assigns them in merge order, just before the final CI run                |
| `docs/ux-backlog.md`               | Only the orchestrator edits it, just before the final CI run                              |
| Merges and deploys                 | Finish and verify one before starting the next                                            |

## Keeping it fast and safe

- Keep packages small. Short-lived branches conflict less and review faster.
- While one package waits for approval, build others that don't depend on it.
- Agents stop and report when a decision, permission or access is missing. They
  never work around a block.
- Fix forward if a deploy fails after migrating. Reverting code doesn't undo it.
- `/health` shows only that the app responds. To check the database, open
  `/invite/` plus a made-up token of exactly 43 letters and digits. The invalid
  invite page means the database answered. Sign in as well when auth changes.
- Use synthetic data everywhere until the student data policy is approved.
