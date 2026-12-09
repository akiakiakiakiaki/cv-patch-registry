---
description: Phase 3, planning. Breaks spec and architecture into epics and tickets, checks readiness, writes backlog/PLAN.md.
argument-hint: "[optional: focus, e.g. 'only the MVP for the demo']"
model: opus
---
Focus: $ARGUMENTS

Talk to the developer in the chat language from `AGENTS.project.md`; write tickets and `PLAN.md` in English.

Precondition: approvals `spec` and `architecture` valid (`node scripts/tickets.mjs gates`).

**Do not edit `spec.md` or `architecture.md`.** If planning shows they need a change, describe it in your closing summary and let the developer decide (changing them invalidates their approval). New decisions go into `decisions.md` as `proposed` ADRs.

1. Read `spec.md`, `architecture.md`, `decisions.md`, `templates/ticket.md`, `docs/process.md` (sections "Tickets" and "Model routing").
2. The first epic is always **E-00 Walking Skeleton**, including activation of the git hooks for fresh clones (`"prepare": "git config core.hooksPath .githooks || true"` in the root `package.json`; the hooks themselves already exist in `.githooks/`):
   - **app:** monorepo, lint/typecheck/tests, theme from tokens (light/dark), AppShell with navigation per breakpoint, auth skeleton, DB with first migration, one end-to-end E2E test (mobile + desktop).
   - **library:** monorepo, lint/typecheck/tests, one port with adapter and contract test end to end, a minimal consumer example that runs without a build; no UI, no E2E, no demo check.
   - **adopted project** (spec "Project mode: adopted"): no walking skeleton. E-00 is **Baseline**: the existing lint/typecheck/test commands run green through the kit's git hooks (fix or document what is red), the commands table in `AGENTS.project.md` matches the project, and any setup step the spec's change needs first (e.g. a package manager switch). The current behaviour must stay as it is.
3. Then **vertical slices** (one ticket = one usable piece of function through all layers), not layers.
4. One file per ticket `backlog/T-XXX-short-name.md` from the template. Mandatory fields complete, especially `complexity`, `areas`, `depends_on`, test plan; `platforms`/`desktop_enhancement` for apps only. Tickets with `areas` auth or security and complexity S get `model: sonnet`.
5. Have the `ticket-checker` subagent check all tickets. Improve NOT READY tickets until all are READY or only questions for the developer remain.
6. Write `backlog/PLAN.md`: epics with goal, ticket list in order (ID, title, complexity, areas, depends_on), milestones (when security check, when demo check for apps), rough quota estimate (number of S/M/L tickets).
7. Questions in one batch at the end.

Close: max. 10 lines. Hint:
"If the plan fits: `bash scripts/approve.sh plan`, then `/build`."
