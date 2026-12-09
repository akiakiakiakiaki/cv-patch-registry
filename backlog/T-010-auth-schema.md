---
id: T-010
title: Build the auth tables from @mi/auth/schema without a migration
type: change
status: in_progress
epic: E-01
priority: P1
complexity: S
model: sonnet
areas: [db, auth]
platforms: [web]
depends_on: [T-009]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the auth table definitions from the library so that they match `@mi/auth`, with no change to the database.

## Context
- Spec: F-03, section 5 (no migration)
- Architecture/ADR: ADR-006, ADR-013; library `docs/migration-map.md` "Schema differences"

## Acceptance criteria
1. **Given** `src/lib/db/auth-schema.ts` **When** switched **Then** it uses `defineAuthTables({ extraUserColumns })` with `deletedAt` and `showNameOnPublicPatches` exactly as today (type, default, nullability).
2. **Given** the switched schema **When** `pnpm db:generate` runs **Then** drizzle-kit reports no changes and no file appears in `drizzle/`.
3. **Given** app code using the `MemberRole` type **When** typechecked **Then** it is green (role column is plain text in the library; the app keeps its own type).

## Test plan
- Integration: run `drizzle-kit generate` in a scratch output dir or check `git status drizzle/` stays clean.
- Existing DB and auth tests green.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- If drizzle-kit wants a migration: stop, set the ticket to `blocked` and describe the diff in `questions.md` (a migration is its own ticket, spec section 5).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
