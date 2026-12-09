---
id: T-001
title: Baseline runs green through the kit hooks
type: chore
status: ready
epic: E-00
priority: P0
complexity: S
model: auto
areas: [infra, test]
platforms: [web]
depends_on: []
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the existing checks to run green through the kit's git hooks so that every later ticket starts from a known-good state.

## Context
- Spec: `spec.md` section 3 (baseline), section 11
- Architecture/ADR: ADR-009, ADR-011
- Still on npm: the pnpm switch is T-002.

## Acceptance criteria
1. **Given** a fresh clone **When** `npm install` runs **Then** the `prepare` script `git config core.hooksPath .githooks || true` sets the hooks path.
2. **Given** the current code **When** `npm run typecheck`, `npm run test:run`, `npm run test:e2e` and `npm run build` run **Then** all are green, or each red item is either fixed without behaviour change or documented in `progress.md` with cause and a follow-up note in `inbox.md`.
3. **Given** `AGENTS.project.md` **When** compared with `package.json` **Then** the commands table matches (still npm).
4. No production code behaviour changes.

## Test plan
- Run the four commands through the `test-runner` subagent; record results in `progress.md`.
- No new tests.

## Implementation notes
- The hooks pick the package manager from the lockfile (`.githooks/_lib.sh`); there is no `lint` script, so the hooks skip lint (ADR-011).
- Browser tests run against PGlite in the e2e directory only (`scripts/e2e-prepare.mts`); never against the Supabase development database.
- Never read `.env*`, `.data/`, `backups/`.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
