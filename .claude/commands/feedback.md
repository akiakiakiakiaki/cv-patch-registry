---
description: Feedback lane. Turns collected feedback (chat + inbox.md) into change tickets and updates PLAN.md.
argument-hint: "[feedback text, optional; otherwise inbox.md]"
model: sonnet
---
New feedback: $ARGUMENTS

Talk to the developer in the chat language from `AGENTS.project.md`; write files in English.

1. Collect the feedback: text above + open entries in `inbox.md`.
2. Assign each item to a lane (`docs/process.md`):
   - **Quick:** texts, spacing, small bugs without new behaviour → bundle ticket `CHG-XXX` (complexity S).
   - **Feedback:** new/changed behaviour → own tickets.
   - **Decision:** touches architecture, data model, auth or an ADR → ADR proposal + tickets, note that `architecture` must be approved again.
3. Bundle related items. If the scope changes, adapt `spec.md` (this invalidates the spec approval; say so).
4. Create new tickets from the template, have them checked by `ticket-checker`, slot them into `backlog/PLAN.md`.
   - If you change a ticket after the check (to close its gaps), run `ticket-checker` **once more on the changed tickets only** (profile `lean`: no second check; list the gaps as questions instead). Set a ticket `ready` only after a READY verdict on its final text. Still NOT READY after that second check: leave it `draft` and list the gaps in the question batch instead of guessing further.
   - Do not add proposals of your own beyond what the feedback asks for. Ideas that are not needed now go to `inbox.md` with a one-line cost/benefit note (effort profile: `AGENTS.project.md`, details `docs/process.md`).
5. Mark processed entries in `inbox.md` as done (`- [x] … → T-031`).
6. Questions in one batch with proposed defaults.

Close: table item → lane → ticket, which approvals are needed again, e.g. "`bash scripts/approve.sh plan`, then `/build`."
