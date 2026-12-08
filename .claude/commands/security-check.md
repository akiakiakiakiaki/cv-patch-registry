---
description: Security review of the delta since the last review. At milestones and after auth/DB/permission changes, not after every ticket.
argument-hint: "[optional: focus, e.g. auth]"
model: sonnet
---
Focus: $ARGUMENTS

0. Read the effort profile in `AGENTS.project.md` (missing = `standard`) and keep the review to the delta.
1. Read the last entry in `docs/security/review-log.md`. If nothing in `areas` auth/db/security/api/infra was done since then and no dependency was added: say that a review brings little right now and continue only on explicit request.
2. Commission the `security-reviewer` subagent (base commit, focus).
3. Tickets by profile (`docs/process.md` → "Effort profile"): critical/high always → tickets with `areas: [security]`, priority P0. Medium → tickets for `standard` and `hardened`, `inbox.md` for `lean`. Low → `inbox.md` (tickets with P2 only for `hardened`). Give each inbox entry a one-line cost/benefit note.
4. Append the proposed entry to `docs/security/review-log.md`.

Answer in the chat language from `AGENTS.project.md`: findings by severity, created tickets, whether anything is mandatory before the next demo or release.
