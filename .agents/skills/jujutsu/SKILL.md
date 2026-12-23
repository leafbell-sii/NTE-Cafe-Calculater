---
name: jujutsu
description: Use on any VCS/git operation (status, diff, commit, branch, rebase, push, fetch, conflict, undo) when a `.jj/` directory exists, or when the user explicitly asks to use Jujutsu (`jj`). Do not run raw `git` commands in non-colocated jj repos. Skip for plain Git-only repos without `.jj/`.
---

# Jujutsu (jj) Workflow

Git-compatible VCS with mutable commits, automatic rebasing, no staging area, and working copy as a commit (`@`). **Tested with `jj v0.46.0`.**

## Non-Negotiable Agent Rules

1. **Detect repo type first:** If `.jj/` exists and `.git/` does not, this is a non-colocated jj repo — **never run `git` commands**.
2. **Always pass `--no-pager`** on output commands (`jj --no-pager log`, `jj --no-pager diff`, `jj --no-pager show`, `jj --no-pager bookmark list`, `jj --no-pager workspace list`).
3. **Always pass `-m`** on message commands (`jj desc -m "..."`, `jj squash -m "..."`, `jj split -m "..." <paths>`).
4. **Never run interactive UIs:** avoid `jj squash -i`, `jj split` without paths, `jj resolve`, or bare `jj desc` / `jj commit`.
5. **Verify mutations:** run `jj st` after `squash`, `abandon`, `rebase`, or `restore`.
6. **Use `--git` on diffs:** `jj --no-pager diff --git` for standard `+`/`-` format (default side-by-side line numbers are normal, not corrupted).
7. **Prefer Change IDs** (e.g., `tqpwlqmp`) over Commit IDs (hashes change on rewrite).

## Core Concepts

- **Working copy is `@`:** auto-snapshotted on every `jj` command; no staging area and no need for `jj commit`.
- **Revsets (`-r`):** `@` (working copy), `@-` (parent), `::@` (ancestors), `@::` (descendants), `trunk()..@` (current branch), `bookmarks()`.

## Essential Workflow

1. Check state with `jj st`. If `@` is not empty before starting a new logical task, run `jj new`.
2. **Describe first:** `jj desc -m "<Imperative summary>"` (sentence case, no trailing period, e.g., `"Add validation to user input forms"`).
3. Edit files (automatically part of `@`).
4. Review before finishing: `jj --no-pager show @` or `jj --no-pager diff --git`.
5. Keep each commit atomic. Refine with `jj squash`, `jj split -m "..." <paths>`, or `jj absorb`.

## Pushing & Bookmarks

Bookmarks do not auto-advance like git branches. Only push when explicitly requested.

```bash
# Advance closest bookmark(s) behind @ (jj 0.39+)
jj bookmark advance

# If @ is empty (e.g., after jj commit / jj new), advance to @-
jj bookmark advance --to @-

# Or create / move explicitly
jj bookmark create my-feature -r @
jj bookmark move my-feature --to <change-id>

jj git push -b my-feature
```

A bare `jj bookmark advance` on an empty `@` fails on push (no description); undo with `jj undo`.

## Quick Reference

| Action | Command |
|--------|---------|
| Status | `jj st` |
| Log / Show / Diff | `jj --no-pager log` / `show <id>` / `diff --git` |
| Describe | `jj desc -m "message"` |
| New commit | `jj new` or `jj new -m "message"` (check `jj st` first) |
| Edit commit | `jj edit <id>` / `jj prev -e` / `jj next -e` |
| Squash to parent | `jj squash` (or `-m "message"`) |
| Split by path | `jj split -m "message" <paths>` |
| Auto-distribute | `jj absorb` |
| Rebase | `jj rebase -o <dest>` (`-r` single, `-s` with descendants) |
| Abandon | `jj abandon <id>` |
| Revert | `jj revert -r <id> -B @` |
| Undo / Redo / Restore op | `jj undo` / `jj redo` / `jj op restore <op-id>` |
| Restore files | `jj restore [paths]` (or `--from <id>`) |
| Bookmark list / create / delete | `jj --no-pager bookmark list` / `create <name>` / `delete <name>` |
| Bookmark advance | `jj bookmark advance` (`--to @-` if `@` is empty) |
| Fetch / Push | `jj git fetch` / `jj git push -b <name>` |

## Detailed References (Read Only When Needed)

- **Git cloning, colocated repos, switching jj/git, fetch & push details:** read `references/git-interop.md`
- **Rebase variants, fileset quoting, revert vs undo/op restore, conflicts:** read `references/refining-and-recovery.md`
- **Multiple working copies (`jj workspace`), stale/divergent recovery:** read `references/workspaces.md`