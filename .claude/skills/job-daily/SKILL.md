---
name: job-daily
description: The daily run of the job application agent. Reads employer replies, finds and scores new postings, prepares applications, updates the sheet, and gives one summary. It never submits an application. Use when the candidate types /job-daily or asks for the daily run, and as the prompt target of the scheduled daily task.
---

# Job daily

Safe for an unattended run. It reads, scores, prepares, records, and notifies. It does not submit, send, sign in, create an account, or wait for an answer.

## 1. Start

1. Read `CLAUDE.md` if you did not read it in this session.
2. Decide the mode. The prompt starts with `UNATTENDED RUN.`, or you cannot tell: unattended. The candidate typed the command: attended.
3. Read `private/state.yaml`. If the file is missing or `setup.isComplete` is not `true`: report "Setup is not complete. Run /job-setup." and stop.
4. Note the start time.
5. If `bin/tracker.js` is not in the working directory, this session does not run in the repository folder. Use the full path from the prompt for each file and each command (`node <path>/bin/tracker.js ...`), and write "This task does not run in the repository folder. Open the task in the app and set its folder." under "Problems".

## 2. Phases

Do the phases in this order. Read the file of each phase and follow it from start to end, in the mode from step 1. If a phase fails, write down what failed and go to the next phase. One failed phase does not stop the run.

| Order | Phase | File |
|---|---|---|
| 1 | Inbox | `.claude/skills/job-inbox/SKILL.md` |
| 2 | Find | `.claude/skills/job-find/SKILL.md` |
| 3 | Prepare | `.claude/skills/job-prepare/SKILL.md` |
| 4 | Sync | `.claude/skills/job-sync/SKILL.md` |

Do not follow `.claude/skills/job-apply/SKILL.md` in this run.

If a tool call is refused, that step failed. Write "Permission refused for <tool>" under "Problems" and continue with the next step. Do not look for a different way to do the refused action. A run that waits at a permission prompt continues when the candidate answers the prompt in that session.

## 3. Record the run

Write `lastRun` in `private/state.yaml`: `at` (the start time, UTC), `mode` (`attended` or `unattended`), and `summary` (one line, for example `2 replies, 4 shortlisted, 3 prepared, sheet updated`).

## 4. Notify

- The inbox phase sends its own notifications for employer replies.
- If `dailySummary` is in `notifications.notifyOn`, send one notification with the summary line.
- If the run could not do its work (the mailbox is the wrong one, the sheet rows are out of order, a tool call was refused) and `needsAction` is in `notifications.notifyOn`, send one notification that says what the candidate must do.

## 5. Summary

End the run with this summary. Leave out a section that is empty.

```
Daily run, <date>

Replies
- <company>, <title>: <old status> -> <new status>. <what to do, by when>

New shortlisted (<n>)
- <score> <company>, <title>, <location>

Prepared and waiting for you (<n>)
- <company>, <title>
Type "/job-apply <number>" to send them, or "/job-apply" to see each one first.

Needs you
- <blocked applications, questions from employers, follow-up suggestions, suspicious emails>
- <n> shortlisted postings have no score. Type /job-find to score them.

Problems
- <phase or source>: <what failed>
```

Take `<n>` from `shortlistedWithoutScore` of `node bin/tracker.js stats`. Leave that line out when it is 0.

**Attended:** after the summary, ask if the candidate wants to send applications now, and how many.
