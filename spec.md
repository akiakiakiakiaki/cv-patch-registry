# Specification: Patch Registry, integration of mi-common-libs

**Project type:** app
**Project mode:** adopted (existing repository: this spec describes a change; the existing code is the baseline)

## 1. Goal and context
Patch Registry (Next.js on Vercel) stores synthesizer patches and synth panels for guests and accounts. Its general building blocks (auth, database, mail, storage, HTTP helpers) were extracted into the shared library `mi-common-libs`. This change replaces the app's own copies with the library at tag `v0.1.0`, so there is one shared implementation to maintain. It should be clean and simple, without detours. Users should notice no change beyond the deviations listed in section 9.

## 2. User groups and roles
| Role | Description | Main tasks |
|---|---|---|
| Developer | Maintains and deploys the app | Update the library, set environment variables, deploy, test |
| Guest | No account, patches stay in the browser | Unchanged |
| User | Account | Unchanged: sign up, sign in, patches, synths, profile |
| Admin | Account with the admin area | Unchanged |
| Owner | First account, super admin | Unchanged: setup, roles, backups |

## 3. Scope
### Existing code (baseline)
Next.js 16.4.6 (App Router), React 19, TypeScript 5.8.2, Node 22, npm, Drizzle (12 migrations), Better Auth, PGlite locally or Postgres (Supabase), storage local or Supabase, mail console or Brevo, Vitest (142 test files), Playwright (5 specs). No lint script.

Candidate list (library mapping: `docs/migration-map.md` of the library):

| App module | Classification | Library | Effort | Recommendation |
|---|---|---|---|---|
| `lib/utils` (obscured email, user agent, objects, noop), `users/profile-rules` | general | `@mi/core` | S | replace; the picture rule and `NAME_TAKEN` stay in the app |
| `lib/http` (origin check, limited body/JSON, client address) | general | `@mi/http`, `@mi/next` | S | replace; the app keeps today's response bodies |
| `lib/mail` (mailer, config, providers) | general | `@mi/mail` | S | replace |
| `lib/mail` templates, owner and admin notifications | partly general | `@mi/auth/mails`, `mailEach` | M | texts and recipient selection stay in the app |
| `lib/storage` (provider port, local, Supabase, upload headers) | general | `@mi/storage` | M | replace; app passes its upload types |
| `lib/db/client` | general | `@mi/db` | M | replace; lazy handle, seed and platform guard stay in the app |
| `lib/db/auth-schema` | partly general | `@mi/auth/schema` | M | replace with the factory plus app columns; no migration expected |
| `lib/auth` (config, client, session, roles, attempts) | partly general | `@mi/auth`, `@mi/next` | L | replace; app hooks (setup block, activity log, name check) stay |
| `users-repository`, `users/user-admin`, `domain/policy` | partly general | `@mi/auth` admin actions | S | app policy stays in charge; use library actions only where behaviour is identical |
| setup, starter pack, synths, instruments, patches, activity log, backup, password grant, avatar, user data export, asset validation and SVG sanitizer, `api/client`, i18n, UI | project-specific or not covered by `v0.1.0` | none | - | stays in the app |
| Test helpers | project-specific | `@mi/testing` | S | use only where it replaces a helper 1:1 |

### Must
- F-01 Add `mi-common-libs` as git submodule `libs/mi-common-libs`, pinned to `v0.1.0`, with an https URL. Consume the `@mi/*` packages as described in the library's `docs/consuming.md` (workspace entry, `transpilePackages`, pinned peer versions, duplicate check).
- F-02 Switch from npm to pnpm; update scripts, docs and the command table in `AGENTS.project.md`.
- F-03 Replace the app's own modules with `@mi/core`, `@mi/http`, `@mi/mail`, `@mi/storage`, `@mi/db`, `@mi/auth`, `@mi/next`, following the library's `docs/migration-map.md` and `docs/integration/patch-sheet.md`.
- F-04 App-specific parts stay in the app. The first-run setup keeps working: sign-up is blocked until the owner exists.
- F-05 Auth works with e-mail verification on and off. Production has it on; the local default stays off. The app's sign-up form handles `{ "status": "verification-sent" }`.
- F-06 The app keeps its own mail texts. The new "you already have an account" mail is added in German and English in the same style and links to the forgot-password page. Mails are sent after the response without being cut off on Vercel. The sender name stays "CV Patch Registry".
- F-07 Sign-in works on Vercel preview deployments without per-deployment configuration: the app derives the preview URL itself and passes it to the library.
- F-08 Rate limits count per real client on Vercel: `HTTP_CLIENT_IP_HEADER` and the auth setting use `x-real-ip`.
- F-09 Storage accepts the same upload types as today (`svg`, `png`, `jpg`, `mp3`, `m4a`). SVG sanitizing stays in front of uploads. Upload response headers stay at least as strict, and audio playback keeps working.
- F-10 The app keeps its database guard: no PGlite on Vercel, `DATABASE_URL` required for Postgres.
- F-11 Environment variables switch hard to the library's names, without fallback to old names (table in section 10). `README.md` and `.env.example` describe the new state only; the old-to-new table is not copied into the README.
- F-12 Vercel deployment keeps working, including the fetch of the private submodule (script copied into the app, Install Command, token).
- F-13 Delete the app's obsolete modules only after the integration works: all tests green and manual check done.
- F-14 A short manual checklist for the developer, following the rules in section 4.

### Should
- Use `@mi/testing` helpers where they replace app test helpers 1:1.

### Could (later)
- Nothing planned. Wishes for the library go to `inbox.md`.

### Explicitly out of scope
- New features, UI redesign, changes to patch or layout data formats.
- Changes to `mi-common-libs` from this project.
- Moving modules the library does not cover yet.
- A lint setup.

## 4. Core flows
**Must behave as today** (except section 9): guest use; sign-up, verification, sign-in, sign-out; password reset and change; deactivated account notice; first-run setup; profile and avatar; patch, synth and sample handling including uploads; admin user management; backup export and restore.

**Developer flows**
- Fresh clone: clone with submodules → `pnpm install` → run, test, build.
- Library update: check out a newer tag in the submodule → refresh the copied Vercel script → run the duplicate check and the tests → commit.
- Deploy: set variables and Install Command → push the branch → check the preview → `/security-check` → merge to `main`.

**Manual check (rules)**
- Local development and Vercel preview share one development database and development storage on Supabase. Whatever one creates, the other sees. Production is separate.
- Test only with accounts newly created for this check. They are marked by their display name only (prefix `mi-int-test-`). The e-mail addresses are the developer's own, need no prefix and must not be registered in the development database yet.
- The checklist lists up front which accounts the developer creates. Create only data owned by these accounts.
- Existing accounts, including the developer's manually created test users, are never changed or deleted. Admin actions in the check target only the newly created accounts.
- At the end, delete only the accounts newly created during the check, with the app's normal admin function, never with SQL. Activity log entries may remain.
- No backup restore. Do not trigger the setup: it is already completed in the development database.
- First-run setup is checked only by automated tests, or locally against an empty PGlite database.

## 5. Data
No change to objects, relations or formats. The auth tables (`user`, `session`, `account`, `verification`, `rateLimit`) match the library; no migration is expected, and `drizzle-kit generate` must produce none. Any needed migration is a separate ticket. No data loss. Existing sessions, passwords, storage keys, patch exports and backups keep working. Personal data handling is unchanged.

## 6. Platforms and devices
Web, mobile and desktop, unchanged. Server runtime: Node 22 (at least 22.18).

## 7. Integrations
Unchanged: Supabase (Postgres, Storage), Brevo (mail), Vercel (hosting). New: read access from Vercel to the private library repository on GitHub with a fine-grained token (this repository only, contents read-only, with expiry date).

## 8. Design
Unchanged. The only new user-facing text is the "you already have an account" mail (F-06) and, if needed, messages for new error cases in the existing style.

## 9. Non-functional requirements
- Security: the app is at least as strict as today; `/security-check` before the merge.
- API contracts stay unchanged, except the library's sign-up response with verification on.
- Error responses of the app's own routes keep today's bodies; the library supplies the logic only.
- Accepted deviations that users can notice (library defaults):
  - Sign-in lockout after 5 failures in 15 minutes, per account and per client address.
  - At most 10 sign-in requests per 60 seconds per client address. People on a shared network share the per-address limits.
  - Display names with invisible or control characters are rejected.
  - With verification on, signing up with a registered address gets the same answer as a new one, plus the "you already have an account" mail.
- Further library behaviour changes found during implementation are reported to the developer, not adopted silently.

## 10. Constraints
- Branch `feature/mi-common-libs-integration`; merge to `main` after `/security-check`, the developer's manual test and a checked Vercel preview.
- The developer creates the token and sets Vercel variables and the Install Command when the ticket asks for it.
- Effort profile `lean`. Free tools and the existing Claude Pro plan. No deadline.

### Environment variable changeover (one-time list, names only)
"Local" covers the developer's env files, including the ones used by the `db:*`, `backup:*` and similar scripts. The file used by the `*:prod` scripts needs the production changes as well. Re-check this table against the code before the developer applies it (part of the ticket).

| Old name | New name | Value | Local | Vercel Preview | Vercel Production |
|---|---|---|---|---|---|
| `PATCH_DB_PROVIDER` | `DB_DRIVER` | same; must now always be set | yes | yes | yes |
| `PATCH_DB_DIR` | `DB_PGLITE_DIR` | same; must be set when PGlite is used (no default any more) | only with PGlite | no | no |
| `PATCH_DB_POOL_MAX` | `DB_POOL_MAX` | same; optional | if set today | if set today | if set today |
| `SUPABASE_SERVICE_ROLE_KEY` | `SUPABASE_SECRET_KEY` | same; nothing to do where the new name already exists | check | check | already set (verified) |
| `STORAGE_PROVIDER` | unchanged | same; must be set where the default was used | yes | yes | yes |
| - | `STORAGE_LOCAL_DIR` | new value | only with local storage | no | no |
| - | `HTTP_CLIENT_IP_HEADER` | new value | only for a local production build | **required** | **required** |
| - | `MAIL_FROM_NAME` (existing name) | new value if not set today (library default differs) | yes | yes | yes |
| - | `MAIL_ALLOW_DEV_PROVIDER` | new value | only for a local production build with console mail | no (Brevo) | no |
| - | `MI_LIBS_GITHUB_TOKEN` | new value (secret) | no | **required** | **required** |

- **Removed:** `PATCH_DB_PROVIDER`, `PATCH_DB_DIR`, `PATCH_DB_POOL_MAX`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Optional library variables, not needed here:** `STORAGE_PUBLIC_URL_PREFIX`, `AUTH_TRUSTED_ORIGINS`, `MI_LIBS_REPO_URL`, `MI_LIBS_DIR`.
- **Possibly new:** a Vercel setting or variable to select the pnpm version; `/architect` decides.
- **Unchanged:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AUTH_REQUIRE_EMAIL_VERIFICATION`, `NEXT_PUBLIC_AUTH_REQUIRE_EMAIL_VERIFICATION`, `MAIL_PROVIDER`, `MAIL_FROM_ADDRESS`, `BREVO_API_KEY`, `SETUP_TOKEN`, `PRIVACY_CONTACT_NAME`, `PRIVACY_CONTACT_EMAIL`, `DEVELOPMENT`, `NEXT_PUBLIC_DEBUG_LAYOUT`, `FEATURE_LEGACY_SYNTHS`, `FEATURE_AUDIO`, `NEXT_PUBLIC_FEATURE_AUDIO`.
- **Order:** add the new variables in Vercel before the first deployment of the branch. Keep the old ones until production is verified, so a rollback to the previous deployment works; then delete them.

## 11. Success criteria
- Typecheck, unit tests, browser tests and build are green with pnpm; the library's duplicate check passes.
- `drizzle-kit generate` produces no migration.
- Signed-in users stay signed in; existing passwords and data work.
- The Vercel preview builds, and the manual checklist passes on it.
- The app's replaced modules are deleted; no copy of library logic remains.
- `/security-check` has no open critical or high finding.
