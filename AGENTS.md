<!-- KIT-OWNED: overwritten by kit-update. Project specifics belong in AGENTS.project.md -->
# AGENTS.md: working rules for all agents

This file applies to every agent tool (Claude Code, OpenCode, Codex …).
Project-specific commands and particulars: `AGENTS.project.md`.
Process in detail: `docs/process.md`. Read it only when the task needs it.

## Language
- **Everything written to the repo is English:** code, comments, commits, docs, spec, ADRs, tickets, changelog, and the state files (`progress.md`, `questions.md`, `assumptions.md`, `inbox.md`, `docs/db/pending-contractions.md`), including their headings. Exception: user-facing product text (UI strings, mail templates) in the product's language.
- **Talk to the developer in the chat language** set in `AGENTS.project.md` (default: German): chat, question rounds, summaries.
- Refer to the person you work with as **the developer** in files and reports (not "the human" or "the user"; end users of the product stay "users"). In the chat address them directly.
- The developer may write inputs (brief, answers, notes) in any language. Keep quotes as written; write everything else in English.

## Principles
- Work **ticket-based**. Code changes only with a reference to a ticket in `backlog/` (exception: quick lane, see `docs/process.md`).
- **Decisions** live in `decisions.md`. Never deviate silently: propose a new ADR (status `proposed`).
- **Uncertainties**: not blocking → note an assumption with a default in `assumptions.md` and continue. Blocking → add to `questions.md`, set the ticket to `blocked`, take the next ticket.
- Ask the developer **in batches**, never one question at a time in between.
- Approvals (`.approvals/`) are granted **only by the developer** via `scripts/approve.sh`. Never create or bypass them.
- **Approved documents** (`spec.md`, `architecture.md`, `backlog/PLAN.md`) change only when the developer asks for it or through `/feedback`. Changing one invalidates its approval: always say so explicitly.
- **Safety machinery** (`.claude/settings*.json`, `.claude/hooks/`, `.githooks/`, `.claude/readonly-paths`) is changed by the developer only. If a change seems necessary, describe it and ask.
- **Never route around a guard.** If a hook or permission rule blocks you, do not retry the same effect another way (other tool, split or encoded strings, equivalent command). Report the block and ask. Using a plainly allowed way that hides nothing (e.g. the Write tool for a file a blocked heredoc was meant to create) is fine; mention it in your report. Changes that touch a hook's behaviour also need the tests that pin it updated.

## Code
- **Project type** (`app` or `library`) is set in `spec.md`. UI rules below apply to apps.
- **No hard-coded design values** (colors, spacing, radii, fonts, shadows). Semantic theme tokens only. See `docs/ui-guidelines.md`.
- Mobile first. Every view has loading, empty and error states.
- App code talks only to **ports** (interfaces) of the shared library, never directly to vendor SDKs (DB drivers, mail, video, storage providers).
- New dependency = justify it in the ticket; for infrastructure dependencies an ADR.

## Database
- Schema changes only via the Drizzle schema + `drizzle-kit generate`. Never hand-write migration files, never `drizzle-kit push` against shared databases.
- Restructuring follows **expand → migrate → contract**. Record open contract steps with their condition in `docs/db/pending-contractions.md`.
- Destructive migrations (drop, rename, type change with data loss) are separate tickets with `requires_approval: true`.

## Tests
- Tests first or together with the code. A ticket is done only when lint, typecheck and the affected tests are green.
- Test strategy and levels: `docs/testing.md`. Tests against real databases are non-destructive (create own, clearly marked data and remove it again).
- Keep long test output out of the context: run checks with `node scripts/check.mjs` (short summary, full log in `.claude/runs/`).

## Security
- Never write secrets into files, commits, logs or tickets. Values come from the environment; `.env.example` documents names only.
- Do not read `.env`, `.env.local` and the like, in this project or anywhere else. Ask the developer for needed variables in `questions.md`.
- Folders listed in `.claude/readonly-paths` (e.g. an existing app used as source) are read-only: only read commands there.
- Mark changes to auth, permissions, database schema/RLS, secrets handling or new dependencies with `areas` in the ticket. They trigger a security review (`docs/security.md`).

## Git
- One branch per ticket: `t/<ticket-id>-<short-name>`. Small, meaningful commits, message in English: `T-012: add booking form`.
- Git hooks (`.githooks/`) check secrets, lint, typecheck and tests. **Never skip them** (`--no-verify`, `-n`): fix the reported problem.
- No `git push`, no force, no history rewriting. Pushing is done by the developer.

## Token economy
- **Effort profile** (`AGENTS.project.md`, details `docs/process.md`) sets how much rigor the project pays for. Every proposal of extra work states its rough cost and whether it blocks the current goal; non-blocking ideas go to `inbox.md`.
- Read only what the task needs. Use `node scripts/tickets.mjs` instead of reading all tickets.
- Checks through `node scripts/check.mjs`, ticket bookkeeping through `node scripts/tickets.mjs`; searches through the cheap `explorer` subagent.
- Many small, independent requests in a row: suggest collecting them with `/note` in `inbox.md` and processing them in one batch with `/feedback`.
