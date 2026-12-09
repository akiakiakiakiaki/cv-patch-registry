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

Checked against: `src/` (all `process.env` reads and `src/lib/auth/index.ts`, `src/lib/mail/mailer.ts`), `scripts/`, `playwright.config.ts`, `next.config.mjs`, `drizzle*.config.ts`, and the library readers `readDbConfig`, `readAuthConfig`, `readMailConfig`, `readStorageConfig` / `readLocalStorageConfig` / `readSupabaseStorageConfig`, `readHttpConfig` (+ `createAuth` for `HTTP_CLIENT_IP_HEADER`) and `scripts/vercel-fetch-submodule.sh`. Names only; values are never written here.

Columns: Local = developer's env files (`.env.development.local`, `.env.prod-scripts.local` where the scripts need it). "as today" = value unchanged and no action.

| Old name | New name | Value | Local | Vercel Preview | Vercel Production |
|---|---|---|---|---|---|
| `PATCH_DB_PROVIDER` | `DB_DRIVER` | same; always required (`pglite` or `postgres`) | yes | yes | yes |
| `PATCH_DB_DIR` | `DB_PGLITE_DIR` | same; required with `pglite`, no default | only with PGlite | no | no |
| `PATCH_DB_POOL_MAX` | `DB_POOL_MAX` | same; optional, default 1 (postgres) | if set today | if set today | if set today |
| `SUPABASE_SERVICE_ROLE_KEY` | `SUPABASE_SECRET_KEY` | same; the old name is no longer read | check | check | already set (per spec) |
| - | `STORAGE_LOCAL_DIR` | `public/assets/uploads` | only with `STORAGE_PROVIDER=local` | no | no |
| - | `HTTP_CLIENT_IP_HEADER` | `x-real-ip` on Vercel | required for a local production build; optional in development | **required** | **required** |
| - | `MAIL_ALLOW_DEV_PROVIDER` | `false` (default) | only for a local production build with console mail | no | no |
| - | `MI_LIBS_GITHUB_TOKEN` | secret, read-only token (value never written to files) | no | **required** | **required** |
| `STORAGE_PROVIDER` | unchanged | always required (`local` or `supabase`; `memory` only for tests). Unset: `CONFIG_MISSING` in every environment (`src/lib/storage/index.ts`, no library default). | yes | `supabase` (Vercel rejects `local`) | `supabase` |
| `MAIL_FROM_NAME` | unchanged | not needed: unset gives `CV Patch Registry` (app wrapper in `src/lib/mail/mailer.ts`) | as today | as today | as today |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | unchanged | **check the current value first.** Only `true` and `false` are accepted (any other value: `CONFIG_INVALID`). Unset = off locally (app default), **on** in Preview and Production (library default; on `main` unset meant off). `true` matches spec F-05 for Production; `false` keeps it off where wanted (e.g. Preview). If it is off today, turning it on blocks sign-in for unverified accounts. | `false` or unset | check current value | check current value (`true` matches F-05) |
| `BETTER_AUTH_SECRET` | unchanged | at least 32 characters (library rejects shorter, `CONFIG_INVALID`); replacing it signs everyone out | yes | yes | yes |
| `BETTER_AUTH_URL` | unchanged | required locally too (library). On Preview (`VERCEL_ENV=preview` with `VERCEL_URL`) the value is ignored: it is always derived from `VERCEL_URL` (`src/lib/auth/index.ts`). | `http://localhost:3000` | ignored (derived from `VERCEL_URL`) | canonical URL (used as is) |
| `MAIL_PROVIDER` | unchanged | required in production (`CONFIG_MISSING`), no default there | as today (default `console`) | yes (`brevo`) | yes (`brevo`) |
| `MAIL_FROM_ADDRESS` | unchanged | required for `brevo` | if brevo | yes | yes |
| `BREVO_API_KEY` | unchanged | required with `MAIL_PROVIDER=brevo` | if brevo | yes | yes |
| `DATABASE_URL` | unchanged | required with `DB_DRIVER=postgres` | with postgres | yes | yes |
| `SUPABASE_URL` | unchanged | https required in production | with supabase storage | yes | yes |
| `SUPABASE_STORAGE_BUCKET` | unchanged | required with supabase storage | with supabase storage | yes | yes |
| `DEVELOPMENT`, `NEXT_PUBLIC_DEBUG_LAYOUT`, `FEATURE_LEGACY_SYNTHS`, `FEATURE_AUDIO`, `NEXT_PUBLIC_FEATURE_AUDIO`, `PRIVACY_CONTACT_NAME`, `PRIVACY_CONTACT_EMAIL`, `SETUP_TOKEN` | unchanged | as today | as today | as today | as today |
| - | `ENABLE_EXPERIMENTAL_COREPACK` | `1`, Vercel setting, only if a preview log shows another pnpm version than `packageManager` | no | conditional | conditional |

Vercel setting (not a variable): Install Command `bash scripts/vercel-fetch-submodule.sh && pnpm install` (T-004). Not verified by this ticket; the preview build log decides on `ENABLE_EXPERIMENTAL_COREPACK`.

Read but optional (spec section 10): `STORAGE_PUBLIC_URL_PREFIX` (library default `/assets/uploads`; `playwright.config.ts` sets it empty for the browser tests), `AUTH_TRUSTED_ORIGINS`, `MI_LIBS_REPO_URL`, `MI_LIBS_DIR`. Leave them unset in local files and on Vercel.

**Local file `.env.prod-scripts.local` (for the `*:prod` scripts; not read by this ticket).** Changes against the old file:
- `PATCH_DB_PROVIDER` → `DB_DRIVER=postgres`
- `DATABASE_URL`: set (the production database connection string)
- `PATCH_DB_POOL_MAX` → `DB_POOL_MAX`, only if the old name was set
- `PATCH_DB_DIR` → delete (not used with postgres)
- `STORAGE_PROVIDER=supabase`
- `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`: set
- `SUPABASE_SERVICE_ROLE_KEY` → `SUPABASE_SECRET_KEY`

**Order (spec section 10):** add the new variables and the Install Command in Vercel before the first deployment of the branch. Keep the old variables until production is verified (rollback to the previous deployment works); delete them afterwards.

**Removed (delete from Vercel only after production is verified and no branch with the old form is still built):**
- `PATCH_DB_PROVIDER`, `PATCH_DB_DIR`, `PATCH_DB_POOL_MAX`, `SUPABASE_SERVICE_ROLE_KEY` (old names, see table).
- `NEXT_PUBLIC_AUTH_REQUIRE_EMAIL_VERIFICATION` (removed in T-013; the value is read only by the old client form).

**Differences to the spec table (for the developer):**
1. `AUTH_REQUIRE_EMAIL_VERIFICATION` (listed as unchanged): unset now means on in Preview and Production (on `main` it meant off); other values than `true`/`false` stop the start. Check the current value first; see the row above.
2. `NEXT_PUBLIC_AUTH_REQUIRE_EMAIL_VERIFICATION` (listed as unchanged): removed, see above.
3. `MAIL_FROM_NAME` (listed as "new value if not set today"): no change needed, the app keeps the default `CV Patch Registry`.
4. `MAIL_PROVIDER` (listed as unchanged): the library requires it explicitly in production; Preview is built as production, so it must be set there too.
5. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`: the library enforces the 32-character minimum and requires `BETTER_AUTH_URL` locally (both listed as unchanged). `BETTER_AUTH_URL` is ignored on Preview.
6. `SUPABASE_SECRET_KEY` (Preview "check"): if Preview only has `SUPABASE_SERVICE_ROLE_KEY`, storage fails with `CONFIG_MISSING`; the old name is no longer read.
7. The pnpm switch the spec left open is `ENABLE_EXPERIMENTAL_COREPACK`, conditional (see table). `MI_LIBS_GITHUB_TOKEN` is already in spec section 10.

**Old-name search (AC1):** the repo contains the old names only in `spec.md`, `backlog/`, `docs/`, the read-only `libs/mi-common-libs/`, `assumptions.md` (notes that name them), and these files:
- `src/lib/storage/supabase-storage.ts`: the obsolete storage module, deleted by T-018 (its test `tests/unit/supabase-storage.test.ts` goes with it).
- `tests/unit/storage-wiring.test.ts`: not an obsolete module. It contains the old name only as negative assertions (a `CONFIG_MISSING` case and a "file does not contain the old name" guard). Kept; see assumptions.md.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
