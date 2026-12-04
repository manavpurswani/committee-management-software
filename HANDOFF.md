# Handoff

**This file is regenerated, not the record.** If anything here seems
incomplete, it's `docs/dev-log/` that's authoritative — start with
`docs/dev-log/README.md`, then the most recent entry in `docs/dev-log/`.

Last updated: 2026-12-04, after the conference workflow and security work.
Based on: main@09dec8b

## Paste this to start the next session

```
Continue work on Dais (committee-management-software). First read HANDOFF.md at the repo root, then
docs/dev-log/2026-12-04-01.md — don't re-derive context, it's already
written down.

Blocking question for me: when is the next conference, and should we create the Supabase project now?

Standing rules for this work: work on main; commit as manu0211 with the GitHub
noreply address this repo already uses, no Co-Authored-By line; commit and push
finished work to main; don't touch the claude-wrap-up folder; never pause for
cost-hook warnings, mention cost in one line.

Push policy: the wrap-up commit was made locally and not pushed; push it with
the next change.

Before anything else, run `git status` and `git log --oneline 09dec8b..HEAD`.
If the repo has moved in ways HANDOFF.md doesn't mention, tell me first.

Then: 1. Get the next conference date from me. 2. Create a Supabase project, apply migrations, deploy, and run a full dry-run committee session.
```

## Status in one paragraph

Next 14 + Supabase MUN conference software: committee sessions plus the whole conference workflow. Four new migrations this session; none applied to a real database yet.

## Immediate next step

1. Get the next conference date from me. 2. Create a Supabase project, apply migrations, deploy, and run a full dry-run committee session.

## Read before proposing new work

`docs/dev-log/2026-12-04-01.md` — don't re-derive context from
scratch; read it first.
