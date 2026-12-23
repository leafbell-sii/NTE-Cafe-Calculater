# Git Integration (jj)

## Init & Clone

```bash
jj git clone <url>
jj git init --colocate   # inside an existing git repo
```

## Fetching & Rebasing

```bash
jj git fetch                        # all branches from default remote
jj git fetch --remote <remote-name>
jj git fetch -b <branch-name>
jj rebase -o main                   # update current work onto trunk
```

## Switching Between jj and git (Colocated Repos Only)

Only use this when **both `.jj/` and `.git/` exist**. In non-colocated repos, `git` commands can corrupt jj state.

- **To git mode** (e.g., merge workflows):
  1. Ensure jj working copy is clean: `jj st`
  2. `git checkout <branch-name>`
- **Back to jj mode:** `jj edit <change-id>`
- Always commit work in jj before switching to git; otherwise git may complain about uncommitted changes against HEAD.
- After git operations, the next `jj` command detects and incorporates the changes.

## Pushing Checklist

1. Confirm commits are atomic and descriptions are clean.
2. Confirm the bookmark points to the intended non-empty commit (`jj bookmark advance`, or `--to @-` if `@` is empty, or `jj bookmark create my-feature`).
3. Confirm the user explicitly asked to push.
4. Run `jj git push -b <bookmark-name>`.