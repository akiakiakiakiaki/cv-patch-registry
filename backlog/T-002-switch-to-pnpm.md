---
id: T-002
title: Switch the package manager from npm to pnpm
type: chore
status: ready
epic: E-00
priority: P0
complexity: M
model: auto
areas: [infra]
platforms: [web]
depends_on: [T-001]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the app installed and run with pnpm so that it can consume the library's `workspace:*` packages.

## Context
- Spec: F-02
- Architecture/ADR: ADR-001, ADR-012 (pnpm version = the library's `packageManager`, currently `pnpm@12.26.0` in `~/code/mi-common-libs/package.json`)

## Acceptance criteria
1. **Given** the repo **When** switched **Then** `pnpm-lock.yaml` exists, `package-lock.json` is gone, and `package.json` has `"packageManager"` set to the library's pnpm version.
2. **Given** pnpm **When** `pnpm install`, `pnpm typecheck`, `pnpm test:run`, `pnpm test:e2e`, `pnpm build` run **Then** they are as green as in T-001.
3. **Given** installed dependency versions **When** compared with the npm lockfile **Then** direct dependencies resolve to the same versions (no silent upgrades).
4. **Given** `README.md`, `CONTRIBUTING.md`, script hints in `scripts/*`, `AGENTS.project.md` commands table **When** read **Then** they name pnpm commands.
5. **Given** a commit **When** the hooks run **Then** they use pnpm (lockfile detection).

## Test plan
- Full run of typecheck, unit, e2e and build via `test-runner`.
- Integration: Next.js build output still contains `drizzle/**` and the starter-pack PNG (`outputFileTracingIncludes`).

## Implementation notes
- pnpm's strict `node_modules` can expose undeclared (phantom) dependencies: declare them in `package.json` instead of hoisting everything. A needed hoist setting is acceptable if documented in the ticket's notes.
- `package.json` scripts call `node_modules/.bin/tsx` directly; keep them working.
- No submodule yet (T-003). Vercel picks up pnpm from the lockfile; the Vercel check happens with T-004.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
