---
id: T-018
title: Delete the app modules replaced by the library
type: chore
status: ready
epic: E-02
priority: P1
complexity: M
model: auto
areas: [infra, auth]
platforms: [web]
depends_on: [T-017, T-020, T-021]
requires_approval: true
desktop_enhancement: false
---

## Goal
As the developer I want the replaced app modules removed so that no copy of library logic remains.

## Context
- Spec: F-13 (only after all tests green and manual check done), section 11
- Architecture: section 2 "Module mapping" (left column = candidates for deletion; right column stays)
- `requires_approval: true`: start only after the developer confirmed in chat that the manual check (T-017) passed on the preview.

## Acceptance criteria
1. **Given** the module mapping **When** done **Then** every replaced app module (and its unit tests that only pinned the old implementation) is deleted; app-only parts listed in the right column stay.
2. **Given** the repo **When** searched **Then** no production code or test imports a deleted path, and no function duplicating a library export remains in `src/lib` (list checked in the ticket).
3. **Given** `package.json` **When** read **Then** app dependencies only the deleted code needed are removed (none expected; `better-auth`, `drizzle-orm`, `pg`, `@electric-sql/pglite` stay as peers).
4. **Given** the repo **When** searched for `PATCH_DB_PROVIDER`, `PATCH_DB_DIR`, `PATCH_DB_POOL_MAX`, `SUPABASE_SERVICE_ROLE_KEY` (excluding `spec.md`, `backlog/`, `docs/`) **Then** nothing is found.
5. **Given** the full suite **When** run **Then** typecheck, unit, e2e and build are green, the duplicate check passes and `pnpm db:generate` produces no migration.

## Test plan
- Full run via `test-runner`; dependency check; drizzle-kit generate.

## Implementation notes
- From the E-01 review: do not just delete `tests/db/setup-service.test.ts`, `tests/api/backup-routes.test.ts` or `tests/unit/upload-files.test.ts`: move the first two from `password-attempts` to `attemptsFor(db)`, and repoint the `isValidUploadKey` cases to `upload-url.ts`.
- From the E-01 review: also remove `CONTENT_TYPES`/`contentTypeForKey` and `uploadPublicUrl` from `src/lib/storage/upload-url.ts` once they have no production caller, with their test cases.
- From the E-01 review: re-export `MailContent` from `@mi/mail` instead of the copy in `src/lib/mail/mail-templates.ts`.
- From the E-01 review: the name branch of `profileChangeProblem` (`src/lib/users/profile-rules.ts`) is unreached; reduce it to the picture rule and adjust its test.
- Deletion only, no behaviour change. If a deleted module turns out to still be needed, keep it and record why.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
