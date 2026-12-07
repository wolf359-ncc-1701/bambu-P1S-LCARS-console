---
name: commit-push-flow
description: When the user says commit (提交), also merge into lcars main and push right away, without asking again
metadata:
  type: feedback
---

A request to commit means the whole flow, with no second question:
1. Commit on `lcars-console` (tag `VX.x` if it is a version, see [[version-naming]]).
2. Merge into `lcars/main` in a temporary detached worktree (never touch the local `main` branch, which tracks origin).
3. Push `lcars-console`, `main` and the tag to the `lcars` remote.

**Why:** said on 2026-11-26: "以后提交之后立马推送到main，不用分两次问我".

**How to apply:** only when the user asks to commit; never commit on my own.
