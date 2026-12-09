---
description: Project status for little quota. Approvals, ticket overview, open questions, due contract steps.
model: haiku
---
1. Run `node scripts/tickets.mjs summary` (gates, tickets per status, next tickets).
2. Read `questions.md` (open entries only), the number of open entries in `inbox.md`, `docs/db/pending-contractions.md` (open only) and the last entry in `docs/security/review-log.md`.
3. Answer in at most 15 lines, in the chat language from `AGENTS.project.md`:
   - Approvals
   - Tickets: done / in_progress / ready / blocked
   - Open questions for the developer
   - Inbox: N entries → recommend `/feedback` if useful
   - Contract steps whose condition may be met
   - Security: last review (date/commit); recommend one if auth/db tickets were done since
   - Recommended next command
