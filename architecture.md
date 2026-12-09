# Architecture: Patch Registry, integration of mi-common-libs

Project mode `adopted`. The existing app is the baseline. This document covers only the parts that change and what they connect to. Decisions: `decisions.md`.

## 1. Overview
```mermaid
flowchart LR
  subgraph App["Patch Registry (Next.js, repo root)"]
    UI[UI, i18n, components]
    Routes[API routes + /api/auth catch-all]
    AppLib["App modules (stay)<br/>setup, starter pack, synths, instruments,<br/>patches, activity log, backup, assets, users"]
    Glue["Thin app wiring<br/>getDatabase, getAuth, getMailer, getStorage<br/>+ app auth plugin and guards"]
  end
  subgraph Lib["libs/mi-common-libs @ v0.1.0 (submodule, read-only)"]
    core["@mi/core"]; http["@mi/http"]; mail["@mi/mail"]; storage["@mi/storage"]
    db["@mi/db"]; auth["@mi/auth"]; next["@mi/next"]
  end
  UI --> Routes --> AppLib --> Glue
  Routes --> Glue
  Glue --> core & http & mail & storage & db & auth & next
  db --> PG[(Supabase Postgres / PGlite)]
  storage --> ST[(Supabase Storage / local disk)]
  mail --> BR[Brevo / console]
```

The thin wiring layer is where the app adds its own configuration to the library: lazy singletons, app plugin, guards and upload types. Routes and app modules keep their call sites. Where a library type differs (for example `StorageProvider.put` with configurable extensions), the wiring adapts it instead of changing every caller, as long as that stays a plain mapping.

## 2. Repository structure
```
src/app            routes, API (unchanged paths)
src/lib            app modules; db/auth/mail/storage/http become wiring around @mi/*
src/i18n           texts incl. the new "already registered" mail texts
libs/mi-common-libs  git submodule at v0.1.0 (never edited from here)
scripts/vercel-fetch-submodule.sh  copy of the library script (checked by a test)
pnpm-workspace.yaml  "." + libs/mi-common-libs/packages/*
tests/, e2e/       Vitest, Playwright
drizzle/           migrations (no new one expected)
.githooks/         kit hooks (pick pnpm from the lockfile)
```
Packages used: `@mi/core`, `@mi/http`, `@mi/mail`, `@mi/storage`, `@mi/db`, `@mi/auth` (incl. `/schema`, `/client`, `/mails`), `@mi/next`. Not used: `@mi/testing` (ADR-017).

### Module mapping
| App module (today) | After the change | Stays app code |
|---|---|---|
| `db/client.ts`, `db/server` handle | `@mi/db` `readDbConfig`, `createDatabase` | lazy `getDatabase`, Vercel/PGlite guard, seed |
| `db/auth-schema.ts` | `@mi/auth/schema` `defineAuthTables({ extraUserColumns })` | `deletedAt`, `showNameOnPublicPatches` |
| `auth/index.ts` | `@mi/auth` `createAuth`, `readAuthConfig` | app plugin, `validateProfile`, `onEvent` (ADR-013), preview base URL, `defer` via `after()` |
| `auth/client.ts`, `auth/session.ts` | `@mi/auth/client`, `@mi/next` `getServerSession`, `requireServerUser`, `authRouteHandlers` | role/capability mapping for the UI |
| `auth/roles.ts` | `@mi/auth` `defineRoles` for user/admin/owner | `guest` and capabilities, `domain/policy` |
| `auth/password-attempts.ts` | `@mi/auth` `createAttempts` where identical (protected-action passwords, setup token) | keys and limits of the app's own uses |
| `mail/*` core and providers | `@mi/mail` `createMailer`, `readMailConfig` | app templates, owner/admin notifications |
| auth mail texts | `createAuth({ mails })` with the app's texts | new `alreadyRegistered` text DE/EN |
| `storage/*` providers, headers | `@mi/storage` `createStorage`, `readStorageConfig`, `uploadResponseHeaders` | `contentTypes` incl. svg/mp3/m4a, SVG sanitizer, quota |
| `http/*` | `@mi/http`, `@mi/next` `rejectCrossOriginMutationNext` | `patch-responses`, `setup-responses`, today's error bodies |
| `users/profile-rules.ts`, `utils/{obscured-email,user-agent,objects,noop}` | `@mi/core`, `@mi/core/rules` | picture rule, `NAME_TAKEN` |

Scripts that open the database themselves (`scripts/set-user-role.mjs`, `e2e-prepare.mts`, backup scripts) switch to the new variable names. They use the app's wiring where they already import it.

## 3. Data model
Unchanged. Auth tables `user`, `session`, `account`, `verification`, `rateLimit` now come from `@mi/auth/schema`. App tables: synths, revisions, patches, tags, samples, assets, activity log. The library's lockout and attempt counters use `verification`, like today. Check: `drizzle-kit generate` after the switch must produce no migration (ADR-006). Deletion concept unchanged: admins delete accounts through the admin area.

## 4. Ports and adapters
| Port | Adapter (dev/test) | Adapter (preview/prod) | Configuration (env name) |
|---|---|---|---|
| Database (`@mi/db`) | PGlite (tests, e2e, empty local instance); Postgres for normal local work | Postgres (Supabase) | `DB_DRIVER`, `DATABASE_URL`, `DB_PGLITE_DIR`, `DB_POOL_MAX` |
| Mail (`@mi/mail`) | console (tests, e2e), Brevo (local dev) | Brevo | `MAIL_PROVIDER`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `BREVO_API_KEY`, `MAIL_ALLOW_DEV_PROVIDER` |
| Storage (`@mi/storage`) | local disk (e2e), Supabase dev storage (local dev) | Supabase Storage | `STORAGE_PROVIDER`, `STORAGE_LOCAL_DIR`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` |
| Auth (`@mi/auth`) | Better Auth on the DB port | same | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AUTH_REQUIRE_EMAIL_VERIFICATION`, `HTTP_CLIENT_IP_HEADER` |
| HTTP (`@mi/http`) | pure helpers | same | `HTTP_CLIENT_IP_HEADER` |

Full changeover table: `spec.md` section 10.

## 5. Auth and permissions
- **Sign-in:** e-mail + password; verification on in production, off locally by default (both supported).
- **Roles:** unchanged. `guest`, `user`, `admin`, `owner`; the app's `domain/policy` decides who may manage whom (kickoff assumption).
- **New from the library:**
  - Sign-in lockout of 5 failures in 15 minutes, per account and per address.
  - A sign-in rate limit of 10 requests in 60 seconds per address.
  - Enumeration-safe sign-up `{ "status": "verification-sent" }` when verification is on.
  - Stricter name rules.
- **First-run setup:**
  - Unchanged: token check, owner creation and starter pack stay app code.
  - Until the owner exists, sign-up answers `SETUP_REQUIRED`; that check moves into the app plugin.

## 6. Integrations
| System | Purpose | Direction | Failure behaviour |
|---|---|---|---|
| Supabase Postgres | data | app → DB | request fails with 5xx; migration failure stops startup (`MigrationFailedError`) |
| Supabase Storage | uploads | app → storage, browser → upload target (backup restore) | `StorageError` codes; missing bucket now raises `STORAGE_IO_ERROR` instead of silent success |
| Brevo | mail | app → Brevo | auth mails run after the response; failures are logged as `AUTH_MAIL_FAILED` and the request still succeeds. Other mails behave as today. |
| GitHub (private library repo) | submodule fetch on Vercel | Vercel build → GitHub | build fails with a stage message; the token is never printed |

## 7. Environments and deployment
| Environment | DB | Storage | Mail | Notes |
|---|---|---|---|---|
| Unit/component tests | PGlite in memory/temp dir | memory/local | console/memory | no network |
| Browser tests (e2e) | PGlite in `e2e` dir | local | console | run locally only |
| Local development | Supabase dev (Postgres) | Supabase dev | Brevo | shared with preview |
| Empty local check | PGlite (own dir) | local | console | first-run setup only |
| Vercel preview | Supabase dev | Supabase dev | Brevo | branch deployments; preview URL from `VERCEL_URL` |
| Vercel production | Supabase prod | Supabase prod | Brevo | `main` only, after `/security-check` and manual check |

There is no CI server. The git hooks (typecheck, tests) protect the local branches.

**Deployment order:**
1. Add the new variables and the token in Vercel.
2. Set the Install Command.
3. The developer pushes the branch, and the preview builds.
4. Manual check on the preview.
5. Run `/security-check`.
6. Merge to `main`.
7. Remove the old variables after production is verified (`spec.md` section 10).

## 8. Test strategy (project-specific)
- Existing tests stay the safety net. They change only where a contract changes: the sign-up response, error codes from the library, renamed env variables in test setups and the Playwright config.
- New tests cover:
  - the app plugin: setup block, picture rule, user field;
  - the `validateProfile` and `onEvent` wiring;
  - `defer` via `after()`;
  - the preview base URL;
  - the DB guard;
  - the storage content types;
  - the comparison of the copied Vercel script with the submodule.
- The current behaviour is pinned first, then the switch happens (characterization tests exist in `tests/characterization`).
- The app's old modules are deleted only after everything is green and the manual check passed (F-13).

## 9. Costs and licenses
| Service | Plan | Cost | Limits/notes |
|---|---|---|---|
| Vercel | Hobby (confirmed: private, non-commercial) | 0 € | Hobby is for private, non-commercial use only; commercial use would need Pro (about 20 $/month). Build time grows a bit (submodule fetch, larger install). |
| Supabase | Free (confirmed) | 0 € | Free: max. 2 active projects (dev + prod uses both); a project pauses after about 1 week without activity, production too (known and accepted by the developer); limited DB and storage size. |
| Brevo | Free (confirmed) | 0 € | Free: about 300 mails/day; the new "already registered" mail adds a few. |
| GitHub | Free | 0 € | Private repos free; fine-grained PAT free, needs rotation before expiry. |
| pnpm, Next.js, Better Auth, Drizzle, MUI, mi-common-libs | open source / own | 0 € | No new paid dependency. No new runtime dependency (ADR-014). |
| Claude | Pro (existing) | existing | Effort profile `lean`. |

## 10. Risks and open points
- **`createAuth` extension points** may not cover every current auth detail, for example the failed sign-in entry with the e-mail address (ADR-013). Mitigation: app plugin. A real gap is reported to the developer and goes to `inbox.md`.
- **pnpm workspace with submodule packages:**
  - Dev dependencies of the library packages are installed as well (TypeScript 6, Vitest 5 inside the library). Only the app's own tool versions may run the app's scripts.
  - Where pnpm expects `overrides` depends on the pnpm version (`package.json` or `pnpm-workspace.yaml`). The duplicate check verifies the result.
- **Vercel and Corepack/pnpm version** (ADR-015): verified on the first preview.
- **Shared dev database:** local development and preview write to the same data. The manual check follows the rules in `spec.md` section 4.
- **Rollback:** the previous production deployment stays runnable, because the old variables stay until production is verified.
- **Supabase Free pause:** a paused production project looks like an outage; known and accepted by the developer.
