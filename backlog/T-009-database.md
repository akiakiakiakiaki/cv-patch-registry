---
id: T-009
title: Use @mi/db for the database connection
type: change
status: ready
epic: E-01
priority: P1
complexity: M
model: auto
areas: [db, infra]
platforms: [web]
depends_on: [T-003]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the database connection from `@mi/db` so that the PGlite/Postgres handling exists once, with the same data.

## Context
- Spec: F-03, F-10, section 5, section 10 table (`PATCH_DB_PROVIDER` → `DB_DRIVER`, `PATCH_DB_DIR` → `DB_PGLITE_DIR`, `PATCH_DB_POOL_MAX` → `DB_POOL_MAX`)
- Architecture/ADR: ADR-006, ADR-016; module mapping row `db/client.ts`

## Acceptance criteria
1. **Given** `getDatabase()` **When** called **Then** it uses `readDbConfig` + `createDatabase({ schema, migrationsFolder })`; the lazy handle on `globalThis`, the seed and the shutdown stay app code.
2. **Given** `VERCEL=1` **When** `DB_DRIVER` is not `postgres` or `DATABASE_URL` is missing **Then** startup fails with a clear message (app guard, as today).
3. **Given** `DB_DRIVER` unset **When** the app starts **Then** it fails with the library's `CONFIG_MISSING` (no implicit PGlite).
4. **Given** `scripts/set-user-role.mjs`, `scripts/e2e-prepare.mts`, backup and other scripts, `playwright.config.ts`, tests and `.env.example` **When** read **Then** they use only the new names.
5. **Given** a copy of an existing PGlite DB state from the tests (fixture, never `.data/`) **When** the app starts **Then** migrations run idempotently and data is readable.
6. **Given** a migration failure **When** the app starts **Then** `MigrationFailedError` surfaces as today's startup failure.

## Test plan
- Unit: guard (Vercel + PGlite refused, Postgres without URL refused), missing `DB_DRIVER`.
- Existing `tests/db/*` (PGlite client, lock) adapted to the library; lock behaviour still covered.
- E2E green with `DB_DRIVER=pglite` and `DB_PGLITE_DIR`.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- Local default directory `.data/pglite` is no longer implicit: document `DB_PGLITE_DIR=.data/pglite` in `.env.example` for an empty local instance. Agents never read `.data/`.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
