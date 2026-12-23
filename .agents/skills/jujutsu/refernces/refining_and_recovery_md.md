# Refining, Recovery & Conflicts

## Refining Commits

- **Squash all into parent:** `jj squash` (add `-m "message"` to set description without an editor).
- **Split by path:**
  ```bash
  # Moves src/search.txt into a new first commit; everything else stays with original description
  jj split -m "Add search" src/search.txt
  ```
- **Absorb:** `jj absorb` automatically distributes working-copy edits to the ancestor commits that last modified those lines.
- **Abandon:** `jj abandon <change-id>` removes the commit and rebases its descendants onto its parent.

## Rebasing

`-o` (`--onto`) replaces deprecated `-d`/`--destination`:

```bash
jj rebase -o <destination>             # current branch onto destination
jj rebase -r <change-id> -o <dest>     # single revision only (no descendants)
jj rebase -s <change-id> -o <dest>     # revision and all descendants
jj rebase -o main                      # update branch onto latest main
```

## Revert vs Undo

- **Revert** (adds a new commit undoing changes; `jj backout` no longer exists):
  ```bash
  jj revert -r <change-id> -B @
  ```
- **Undo / Redo** (reverts the repo state to before the previous command; takes no operation ID):
  ```bash
  jj undo
  jj redo
  ```
- **Restore specific operation:**
  ```bash
  jj --no-pager op log
  jj op restore <operation-id>
  ```

## Restoring Files & Fileset Quoting

```bash
jj restore                                      # discard all uncommitted changes in @
jj restore path/to/file.txt                     # specific file
jj restore --from <change-id> path/to/file.txt  # from another revision
```

jj parses file arguments as [fileset expressions](https://docs.jj-vcs.dev/latest/filesets/). Paths with parentheses fail to parse, and a leading `~` means "everything except" (`jj restore ~scratch.txt` discards every file *other than* `scratch.txt`). Wrap such paths as `file:"..."` inside single quotes:

```bash
jj restore 'file:"docs/notes (draft).md"' 'file:"~scratch.txt"'
```

## Conflicts

jj allows committing conflicts. **Do not run `jj resolve`** (interactive).
1. Run `jj st` to locate conflicted files.
2. Edit the files directly to remove conflict markers.
3. Run `jj st` to confirm resolution.