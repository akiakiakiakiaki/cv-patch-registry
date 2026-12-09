---
id: T-003
title: Add mi-common-libs as pinned submodule and workspace packages
type: chore
status: ready
epic: E-00
priority: P0
complexity: M
model: auto
areas: [infra, security]
platforms: [web]
depends_on: [T-002]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the `@mi/*` packages available in the app at tag `v0.1.0` so that the modules can switch to them one by one.

## Context
- Spec: F-01
- Architecture/ADR: ADR-012; library `docs/consuming.md` (read-only at `~/code/mi-common-libs`)
- New dependencies (justification): `@mi/core`, `@mi/http`, `@mi/mail`, `@mi/storage`, `@mi/db`, `@mi/auth`, `@mi/next` are the goal of the spec (F-01, F-03). `better-auth` moves from `^1.7.10` to exactly the library's tested version (`packages/auth/package.json` devDependencies, currently 1.7.29); `drizzle-orm` pinned exactly (currently 0.45.4).

## Acceptance criteria
1. **Given** the repo **When** set up **Then** `.gitmodules` has `libs/mi-common-libs` with the https URL `https://github.com/akiakiakiakiaki/mi-common-libs.git`, and the gitlink points to the commit of tag `v0.1.0`.
2. **Given** `pnpm-workspace.yaml` **When** read **Then** it lists the app and `libs/mi-common-libs/packages/*`; the app depends on the seven `@mi/*` packages with `workspace:*`.
3. **Given** `next.config.mjs` **When** built **Then** `transpilePackages` lists the seven packages and `pnpm build` is green.
4. **Given** the peers **When** `node libs/mi-common-libs/scripts/mi-check-deps.mjs` and the `pnpm list … | … --stdin` check run **Then** both exit 0 (one version each of `better-auth` and `drizzle-orm`, equal to the library's).
5. **Given** a unit test **When** it imports one export from each `@mi/*` package **Then** it passes (smoke test; no app module switched yet).
6. **Given** all existing tests **When** run **Then** they are green with `better-auth` 1.7.29 (behaviour unchanged).

## Test plan
- Unit: `tests/unit/mi-packages-smoke.test.ts` (one import per package).
- Full typecheck, unit, e2e, build via `test-runner`; both dependency checks.

## Implementation notes
- Overrides: put them where the installed pnpm version reads them (`pnpm-workspace.yaml` or `package.json`); the duplicate check proves it.
- Never edit files inside `libs/mi-common-libs`. If something there blocks, note it in `inbox.md` and set the ticket to `blocked`.
- The app's own Vitest/TypeScript must run the app's scripts (the library's dev dependencies are installed too, ADR-001).
- Fetching the submodule needs GitHub access on the developer's machine; if `git submodule add` cannot authenticate, add a question to `questions.md` and block.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
