---
id: T-016
title: Verify the env changeover and update README and .env.example
type: chore
status: in_progress
epic: E-02
priority: P1
complexity: S
model: auto
areas: [docs, infra]
platforms: [web]
depends_on: [T-004, T-006, T-007, T-008, T-009, T-012, T-013, T-014, T-015]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want one verified list of every environment variable change so that I can update my local files and Vercel once.

## Context
- Spec: F-11, section 10 (table; "re-check this table against the code before the developer applies it")
- Architecture: section 4 port table, section 7 deployment order

## Acceptance criteria
1. **Given** the code, scripts, `playwright.config.ts` and `next.config.mjs`, excluding the obsolete modules and their tests that T-018 deletes, **When** searched **Then** no old name (`PATCH_DB_PROVIDER`, `PATCH_DB_DIR`, `PATCH_DB_POOL_MAX`, `SUPABASE_SERVICE_ROLE_KEY`) remains; the excluded files are listed in this ticket.
2. **Given** the spec table **When** compared with every variable the app and the library read **Then** this ticket's section "Verified changeover" holds the final table (old name → new name → value same / new value needed → local / Vercel Preview / Vercel Production), names only, including the Vercel pnpm/Corepack setting if T-004 found one. Differences to the spec table are listed separately for the developer.
3. **Given** `.env.example` **When** read **Then** it lists exactly the current names, grouped, with short comments, no values except harmless defaults that are already public in the spec (e.g. `x-real-ip`).
4. **Given** `README.md` **When** read **Then** setup describes the new state (pnpm, `git clone --recurse-submodules`, variables); it does not contain the old→new table.
5. **Given** `AGENTS.project.md` **When** read **Then** the commands table names pnpm commands and the structure line mentions the submodule as added.

## Test plan
- `grep` for the old names over the repo (excluding `docs/`, `backlog/`, spec and the listed obsolete files) returns nothing.
- Typecheck and unit tests green (no code change expected).

## Implementation notes
- From the E-01 review: the Architecture table in `README.md` still names `mail-types.ts`, `providers/` and `mail-config.ts` as the mail port. The port is `@mi/mail`; new providers go into the library. Update that row too.
- Developer (2026-12-08): the "Verified changeover" section must list `NEXT_PUBLIC_AUTH_REQUIRE_EMAIL_VERIFICATION` under "removed"; `spec.md` section 10 stays unchanged.
- From the T-011 review: the library rejects a `BETTER_AUTH_SECRET` shorter than 32 characters, and `BETTER_AUTH_URL` is required locally too. List both in "Verified changeover"; replacing the secret signs everyone out (spec section 11).
- From the T-011 review: state which value `AUTH_REQUIRE_EMAIL_VERIFICATION` needs in Preview and Production. Its `NEXT_PUBLIC_` counterpart was removed in T-013: list it under the differences to the spec table, to be deleted from Vercel only after production is verified and no branch with the old form is still built.
- Never read `.env*` files other than `.env.example`.
- Variable names only; never values of secrets.

## Verified changeover
_(filled by the implementer)_

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
