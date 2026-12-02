---
name: northwind-pr
description: Write a pull request description in Marcus's house format (ticket ID title, plain-language change, real verification commands, honestly ticked acceptance criteria, deliberately not done). Use whenever a PR description is needed on this team, when a PR was bounced for its description, or when the user invokes /northwind-pr, optionally with a branch name.
---

# /northwind-pr

Write the pull request description for a branch in the team's required format. Marcus bounces anything else.

## Usage

```
/northwind-pr                         # the current branch
/northwind-pr NWP-101-export-options  # a named branch (worktrees share one repo, so any local branch works)
```

## Steps

### 1. Read before writing anything

Do all of these first. Do not draft until they are done.

- `git log main..<branch> --oneline`: what was done, in what order.
- `git diff main...<branch> --stat`, then the diff itself: what actually changed.
- The ticket in `docs/tickets/` that matches the branch's ticket ID: its acceptance criteria verbatim and its out-of-scope list.
- The spec in `docs/specs/` for that ticket, if one exists: where the build departed from the plan.
- Verification evidence that exists in the session or the commit messages: commands that were run and what they printed.

If the branch has no ticket ID (an unasked fix), say so and use a short, descriptive prefix such as `fix:` in its place.

### 2. Write it in this exact shape

```
Title: <TICKET-ID>: <what it does, plain language, under 70 chars>

## What changed
One paragraph, plain language. What can someone do now that they could not before?
Not a file list.

## How I verified it
- `<exact command>`: <what it printed, e.g. the test summary line>
- <what was clicked or requested, and what appeared>

## Acceptance criteria
- [x] <criterion, verbatim from the ticket>: <where it is met / how it was proven>
- [ ] <criterion>: partial; <which half is done and which is not>

## Deliberately not done
- <out-of-scope item or follow-up, and where it lives instead (ticket, branch, PR)>
```

If the repository's `CLAUDE.md` requires a business impact line, add `**Business impact:** <one line>` directly under the title.

### 3. Hand it back

Print the description. Offer the `gh pr create --title ... --body-file ...` command, and run it only when the user says so.

## Rules

- **Never claim a verification step that was not actually run.** Every line under "How I verified it" must point to a command whose output you saw in this session or that is recorded in a commit message. If you cannot find evidence for something, leave it out and list it under "Deliberately not done" as unverified. A missing check is a gap; an invented one is a lie.
- Tick a criterion only when you can point to the code and the proof. A partial criterion is unticked, with a note.
- Plain language over ceremony. No emoji, no filler, no summary of the summary.
- One PR, one concern. If the diff mixes a feature with tooling or an unrelated fix, say so at the top and recommend splitting.
