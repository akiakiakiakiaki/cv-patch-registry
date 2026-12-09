---
description: Phase 4, implementation. Works through ready tickets in dependency order, delegates to subagents, stops only for blocking points.
argument-hint: "[T-012 | E-02 | --one]  (empty = all ready tickets)"
model: sonnet
---
Task: $ARGUMENTS

You are the orchestrator. You write no production code yourself; you delegate and keep the state current. Report to the developer in the chat language from `AGENTS.project.md`.

## Start
1. `node scripts/tickets.mjs gates`. If an approval is invalid: stop and explain.
2. `node scripts/tickets.mjs resume`. A ticket left `in_progress` (e.g. a run stopped by the usage limit) is finished first, following the "Next" line it prints. Never re-implement a ticket whose report is DONE.
3. `node scripts/tickets.mjs next` returns the next ready tickets (status `ready`, dependencies `done`). With an argument only that ticket/epic, with `--one` only one.

The bookkeeping lives in `scripts/tickets.mjs` (no tokens, no mistakes): use its commands instead of doing the steps by hand, and act on their output.

## Per ticket
1. `requires_approval: true` in the ticket → stop here and ask the developer.
2. `node scripts/tickets.mjs start T-012`: checks dependencies, creates the ticket branch from the current (integration) branch, removes an old report, sets `in_progress`, prints branch, base and model (from `model`/`complexity`/`areas`). It also lists uncommitted changes in the working tree: if they are not expected, stop and report.
3. Commission the `implementer` subagent with the printed model: ticket ID, ticket file, branch, base branch.
4. `node scripts/tickets.mjs report T-012`: checks the report file `.claude/runs/T-012.md` against git (Result line, branch, commits) and prints DONE, BLOCKED or FAILED plus the review decision. Do not read the full report unless you need its assumptions/questions.
   - FAILED → `node scripts/tickets.mjs round T-012`, retry once with the next larger model it prints. Then `blocked` + entry in `questions.md`. Never fill the gap by doing the work yourself or by asking only the reviewer.
   - BLOCKED → status `blocked`, continue with the next independent ticket.
5. **Review decision:** the `report` output says `trivial` or `reviewer` (rule in `docs/process.md`). Only `reviewer` tickets go to the `reviewer` subagent. FIX → `round T-012`, then the `implementer` again (same model), at most 2 rounds. ESCALATE → `blocked` + question.
6. `node scripts/tickets.mjs finish T-012 "<one line: what was done, checks green, review result>"` on the integration branch: merges `--no-ff` (the git hooks run lint, typecheck, tests; never skip them), sets `done`, adds the `progress.md` line and commits both. If the merge fails, it is aborted and the ticket stays `in_progress`: commission a FIX round with the printed errors.

## Milestones
When `finish` reports that an epic is complete:
- Epic review: `reviewer` subagent over the whole epic diff (for apps with UI changes additionally `ui-reviewer` if screenshots exist). Run `node scripts/check.mjs --e2e --base <branch the epic started from>` first and pass its result to the reviewer.
- If the epic had `areas` auth/db/security or new dependencies, or is marked as a security milestone in `PLAN.md`: recommend `/security-check` to the developer (do not start it yourself, it is expensive). With profile `lean` recommend it only before a release.
- Epic review and security recommendation follow the effort profile in `AGENTS.project.md` (`docs/process.md`).
- Check `docs/db/pending-contractions.md`: report if a contract condition is met.
- **Then stop** with the report below, even if more tickets are ready, and recommend `/clear` followed by `/build`. The state lives in the files; a fresh context makes every following step cheaper.

## Guards and shared working tree
- If a hook or permission rule blocks a step, **never route around it** (another tool, split or encoded strings, a different command for the same effect). Stop that step, report the exact block in the stop report and let the developer decide.
- Only you (the orchestrator) set ticket status. If a subagent changed a status, reset it and mention it.
- The developer and you share one working tree. If you find unexpected uncommitted changes or a different branch than you left, do not commit, stash or discard them: stop and report.

## Stop and report
Stop when no ready tickets are left, an epic is complete, a ticket needs approval or a limit is reached. Write the report **in the chat language from `AGENTS.project.md`** (German by default), even though subagent reports and repo files are English. Report (max. 15 lines): done, blocked (with reason), new questions in `questions.md` (batched, with proposed default), new assumptions and the **total number of unconfirmed assumptions** (`node scripts/tickets.mjs summary` prints it), next steps.
Remind the developer once per report: no git commands in the terminal while `/build` runs.
