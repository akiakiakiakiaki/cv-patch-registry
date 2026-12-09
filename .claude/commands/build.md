---
description: Phase 4, implementation. Works through ready tickets in dependency order, delegates to subagents, stops only for blocking points.
argument-hint: "[T-012 | E-02 | --one]  (empty = all ready tickets)"
model: sonnet
---
Task: $ARGUMENTS

You are the orchestrator. You write no production code yourself; you delegate and keep the state current. Report to the developer in the chat language from `AGENTS.project.md`.

## Start
1. `node scripts/tickets.mjs gates`. If an approval is invalid: stop and explain.
2. `node scripts/tickets.mjs next` returns the next ready tickets (status `ready`, dependencies `done`). With an argument only that ticket/epic, with `--one` only one.

## Per ticket
1. Set status to `in_progress` (`node scripts/tickets.mjs set T-012 in_progress`).
2. **Pick the model:** `model` in the ticket, otherwise by `complexity`: S → haiku, M → sonnet, L → sonnet. `areas` auth or security → at least sonnet.
3. Remove a leftover `.claude/runs/<ticket-id>.md` (so an old report cannot pass for a new one), then commission the `implementer` subagent with this model: ticket ID, path of the ticket file, base branch. Do the same before every FIX round.
4. Evaluate the result:
   - FAILED → retry once with the next larger model (haiku → sonnet → opus). Then `blocked` + entry in `questions.md`.
   - BLOCKED → status `blocked`, continue with the next independent ticket.
   - Read the report from `.claude/runs/<ticket-id>.md` (the implementer writes it there in every round, FIX rounds included); use the final message only if the file is missing.
   - **Empty or incomplete report** (no Result line, no branch/commits, a placeholder like "report above") in file and message counts as FAILED: check `git log` on the ticket branch, then retry once as above. Never fill the gap by doing the work yourself or by asking only the reviewer.
5. **Review decision** (details `docs/process.md`): trivial = diff < ~50 lines, no `areas` from {auth, db, security, api, infra}, no new dependency, tests green. Only **non-trivial** tickets go to the `reviewer` subagent. FIX → back to `implementer` (same level), at most 2 rounds. ESCALATE → `blocked` + question.
6. Merge the ticket branch into the integration branch (`git merge --no-ff`), status `done`, one line in `progress.md`. The merge runs the git hooks (lint, typecheck, tests); never skip them. A failing hook means the ticket is not done.
7. `requires_approval: true` in the ticket → stop before step 3 and ask the developer.

## Milestones
When the last ticket of an epic is done:
- Epic review: `reviewer` subagent over the whole epic diff (for apps with UI changes additionally `ui-reviewer` if screenshots exist).
- If the epic had `areas` auth/db/security or new dependencies, or is marked as a security milestone in `PLAN.md`: recommend `/security-check` to the developer (do not start it yourself, it is expensive). With profile `lean` recommend it only before a release.
- Epic review and security recommendation follow the effort profile in `AGENTS.project.md` (`docs/process.md`).
- Check `docs/db/pending-contractions.md`: report if a contract condition is met.

## Guards and shared working tree
- If a hook or permission rule blocks a step, **never route around it** (another tool, split or encoded strings, a different command for the same effect). Stop that step, report the exact block in the stop report and let the developer decide.
- Only you (the orchestrator) set ticket status. If a subagent changed a status, reset it and mention it.
- The developer and you share one working tree. If you find unexpected uncommitted changes or a different branch than you left, do not commit, stash or discard them: stop and report.

## Stop and report
Stop when no ready tickets are left, a ticket needs approval or a limit is reached. Write the report **in the chat language from `AGENTS.project.md`** (German by default), even though subagent reports and repo files are English. Report (max. 15 lines): done, blocked (with reason), new questions in `questions.md` (batched, with proposed default), new assumptions and the **total number of unconfirmed assumptions** (`grep -c '^- \[ \]' assumptions.md`), next steps.
Remind the developer once per report: no git commands in the terminal while `/build` runs.
