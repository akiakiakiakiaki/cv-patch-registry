---
id: T-020
title: Install a single copy of next by pinning @types/node
type: chore
status: in_progress
epic: E-02
priority: P1
complexity: S
model: auto
areas: [infra]
platforms: [web]
depends_on: [T-014]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want only one installed copy of `next`, so that the `dedupe` workaround in the tests is not needed.

## Context
- Requested by the developer (2026-12-08), to be done before T-018.
- Two copies of `next@16.4.6` are installed because of different `@types/node` peers: 22.x from the app, 26.x from the library packages.
- Today: `vitest.config.mts` has `dedupe: ["next"]` (T-014); `pnpm-workspace.yaml` has `overrides`.

## Acceptance criteria
1. **Given** `pnpm-workspace.yaml` **When** read **Then** `overrides` pins `@types/node` to the app's version from `package.json`.
2. **Given** an install **When** `node_modules/.pnpm` is listed **Then** there is exactly one `next@…` directory.
3. **Given** `vitest.config.mts` **When** read **Then** the `dedupe` workaround and its comment are gone.
4. **Given** the full suite **When** run **Then** typecheck, unit, e2e and build are green.

## Test plan
- `ls node_modules/.pnpm | grep '^next@'` shows one entry; full run of typecheck, unit, e2e and build.

## Implementation notes
- Never edit `libs/mi-common-libs`. No other version changes in the lockfile beyond what the pin causes.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Assumptions in `assumptions.md`, no open blocking questions
