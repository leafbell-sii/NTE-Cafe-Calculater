# Workspaces (Rarely Needed)

A workspace is an extra working copy + `@` commit sharing the same commits, operations, and bookmarks (jj's equivalent of `git worktree`). For anything beyond basics, see the [official docs](https://docs.jj-vcs.dev/latest/working-copy/#workspaces).

## Commands

```bash
jj workspace add ../my-tests                            # name = dir basename, parent = @-
jj workspace add --name tests -r <change-id> ../my-tests
jj --no-pager workspace list
jj workspace root [--name <ws>]
jj workspace forget [<ws>]                              # does NOT delete files on disk; rm separately
jj workspace rename <new-name>
```

In `jj log`, each workspace's `@` appears as `<workspace-name>@`.

## Semantics & Safety

- **Isolation by default:** `jj workspace add` creates a fresh empty commit; files are never live-mirrored.
- **Propagation at command boundaries:** each `jj` command snapshots files and reads the op log (no filesystem watcher).
- **Stale working copy:** if another workspace rewrites this workspace's `@`, run `jj workspace update-stale`.
- **Avoid sharing `@`:** `jj edit <id>` lets two workspaces point to the same change. Mutating it from one makes the other stale and can produce a **divergent commit** (`xyz??` in `jj log`).
- **Always pair cleanup:** never `rm -rf` a workspace directory without also running `jj workspace forget <name>`.