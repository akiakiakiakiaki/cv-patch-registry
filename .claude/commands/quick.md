---
description: Quick lane. Implements a small change without new behaviour (text, spacing, small bug) right away and documents it afterwards as a CHG ticket.
argument-hint: "<small change>"
model: sonnet
---
Change request: $ARGUMENTS

1. Check that it really is the quick lane: no new behaviour, no `areas` from {auth, db, security, api, infra}, likely < ~50 lines of diff. If not: stop and suggest `/note` or `/feedback`.
2. Implement on a small branch `chg/<short-name>` from the integration branch; the rules in `AGENTS.md` apply (theme tokens!).
3. Checks via `node scripts/check.mjs --base <integration branch>` (adds E2E by itself when UI paths changed).
4. Commit `CHG-XXX: <what>` (English), merge. Never skip the git hooks.
5. Create the ticket file `backlog/CHG-XXX-short-name.md` with status `done` (short form: reason, change, commit).

Answer: 2–3 lines in the chat language from `AGENTS.project.md`.
