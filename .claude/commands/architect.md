---
description: Phase 2, architecture. Adopts the default decisions, documents only deviations, writes architecture.md and decisions.md.
argument-hint: "[optional: requirements]"
model: opus
---
Requirements from the developer: $ARGUMENTS

Talk to the developer in the chat language from `AGENTS.project.md`; write files in English.

Precondition: approval `spec` valid. Check with `node scripts/tickets.mjs gates`. If not: stop and point to `bash scripts/approve.sh spec`.

1. Read `spec.md`, `templates/default-decisions.md`, `templates/architecture.md`, `templates/adr.md`.
2. **Adopt the defaults:** copy the default ADRs to `decisions.md` (status `accepted`) unless the spec speaks against them. For project type `library`, ADR-002 (web app), ADR-003 (native UI), ADR-004 (design tokens) and ADR-008 (hosting) do not apply: leave them out and say so in one ADR.
2b. **Project mode `adopted`:** the existing stack is the baseline. Record what the code already uses (framework, DB, auth, hosting, package manager) as `accepted` ADRs marked "existing", even where it differs from the defaults; propose a default ADR only where the spec's change needs it. Never plan a rewrite the spec does not ask for.
3. **Justify deviations only:** where the spec demands something else (platforms, integrations, data volume, offline, legal), add a new ADR with status `proposed` and reasons. Decisions the developer already made in the spec become ADRs without asking again.
4. Write `architecture.md` from the template: building blocks, data model (rough), library ports needed, integrations, deployment, environments, risks.
5. Extend `AGENTS.project.md` (commands/structure once settled). New environment variables only as names in `.env.example`.
6. **Cost check:** list every element that can cost money or whose free plan has limits (e.g. Vercel Hobby non-commercial only, Supabase Free pauses after inactivity, Apple Developer 99 $/year). Goes into `architecture.md`, section "Costs and licenses".
7. Open questions in one batch (as in /kickoff, with proposed defaults).

Close: max. 10 lines on what to check, especially all `proposed` ADRs and costs. Hint:
"If it fits: `bash scripts/approve.sh architecture` (it offers to accept the proposed ADRs), then `/plan`."
