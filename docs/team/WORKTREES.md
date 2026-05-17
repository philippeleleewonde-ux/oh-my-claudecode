# Team Git Worktree Integration

Isolation strategy for concurrent workers via per-worker git worktrees. This is the runtime reference — user-facing workflow lives in [`skills/team/SKILL.md`](../../skills/team/SKILL.md).

## Why

MCP workers can operate in isolated git worktrees to prevent file conflicts between concurrent workers. Each worker writes to its own branch, which is later merged back into the team's base branch.

## How It Works

1. **Worktree creation**: Before spawning a worker, call `createWorkerWorktree(teamName, workerName, repoRoot)` to create an isolated worktree at `.omc/worktrees/{team}/{worker}` with branch `omc-team/{teamName}/{workerName}`.

2. **Worker isolation**: Pass the worktree path as the `workingDirectory` in the worker's `BridgeConfig`. The worker operates exclusively in its own worktree.

3. **Merge coordination**: After a worker completes its tasks, use `checkMergeConflicts()` to verify the branch can be cleanly merged, then `mergeWorkerBranch()` to merge with `--no-ff` for clear history.

4. **Team cleanup**: On team shutdown, call `cleanupTeamWorktrees(teamName, repoRoot)` to remove all worktrees and their branches.

## API Reference

| Function | Description |
|----------|-------------|
| `createWorkerWorktree(teamName, workerName, repoRoot, baseBranch?)` | Create isolated worktree |
| `removeWorkerWorktree(teamName, workerName, repoRoot)` | Remove worktree and branch |
| `listTeamWorktrees(teamName, repoRoot)` | List all team worktrees |
| `cleanupTeamWorktrees(teamName, repoRoot)` | Remove all team worktrees |
| `checkMergeConflicts(workerBranch, baseBranch, repoRoot)` | Non-destructive conflict check |
| `mergeWorkerBranch(workerBranch, baseBranch, repoRoot)` | Merge worker branch (--no-ff) |
| `mergeAllWorkerBranches(teamName, repoRoot, baseBranch?)` | Merge all completed workers |

## Important Notes

- `createSession()` in `tmux-session.ts` does NOT handle worktree creation — worktree lifecycle is managed separately via `git-worktree.ts`
- Worktrees are NOT cleaned up on individual worker shutdown — only on team shutdown, to allow post-mortem inspection
- Branch names are sanitized via `sanitizeName()` to prevent injection
- All paths are validated against directory traversal

## Branch Naming

Worker branches follow the pattern `omc-team/{teamName}/{workerName}` (e.g. `omc-team/fix-ts-errors/worker-1`). Branch names are sanitized to lowercase letters, numbers, hyphens, and forward slashes; characters outside that set are rejected.

## Merge-back Strategy

When merging worker branches back into the base branch:

1. Call `checkMergeConflicts(workerBranch, baseBranch, repoRoot)` first — this performs a dry-run merge and aborts before any state change.
2. If clean, call `mergeWorkerBranch(workerBranch, baseBranch, repoRoot)`. This uses `git merge --no-ff` so each worker contribution appears as a distinct merge commit, preserving the audit trail of who did what.
3. For batch merging of an entire team, use `mergeAllWorkerBranches(teamName, repoRoot, baseBranch?)` which iterates workers in completion order.

If a conflict is detected, the merge is aborted and the lead must decide between manual resolution or reassigning the affected files to a single worker for a follow-up pass.

## Cleanup

`cleanupTeamWorktrees(teamName, repoRoot)` is called as part of `TeamDelete` post-processing. It:

1. Lists all worktrees under `.omc/worktrees/{teamName}/`
2. For each: `git worktree remove --force`
3. Deletes the corresponding `omc-team/{teamName}/{workerName}` branch
4. Removes the parent directory `.omc/worktrees/{teamName}/` if empty

Individual worker shutdown does **not** trigger cleanup — this is intentional so that post-mortem inspection of a failed worker's changes is possible.
