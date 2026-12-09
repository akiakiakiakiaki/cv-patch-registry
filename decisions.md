<!-- PROJECT-OWNED. Architecture decisions (ADRs). Append only; changes via a new ADR with "superseded". Template: templates/adr.md -->
# Decisions: Patch Registry

Project mode `adopted`: ADRs marked **(existing)** record what the code already uses. They are the baseline, not a plan to rebuild.

## ADR-001: Single Next.js app in the repository root, pnpm workspace for library packages only
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** The kit default is a pnpm + Turborepo monorepo with `apps/*` and `packages/*`. The app lives in the repository root, and the spec asks for the pnpm switch only to consume the library's `workspace:*` packages, with no restructuring.
- **Decision:** **(existing)** The app stays in the root. pnpm replaces npm (spec F-02). The workspace lists the root and `libs/mi-common-libs/packages/*` only. No Turborepo.
- **Alternatives:** Move to `apps/web` (default ADR-001): a rewrite of paths, configs and deployment that nobody asked for.
- **Consequences:** No build orchestration needed for one app. The library's packages are workspace members, so `pnpm install` also installs their dev dependencies (larger install).

## ADR-002: Web with Next.js (App Router) and MUI
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Matches the default.
- **Decision:** **(existing)** Next.js 16.4.6 (App Router), React 19, MUI 9.
- **Consequences:** `@mi/next` requires `next >=16.4.6 <17`, which is already met.

## ADR-003: Native apps later with Expo
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** Kit default kept for a possible later stage. Nothing is planned; the spec covers the web only.
- **Consequences:** None now.

## ADR-004: Styling
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** The kit default is W3C design tokens through Style Dictionary. The app has its own MUI theme, and the spec excludes any UI change.
- **Decision:** **(existing)** The existing MUI theme stays the source of styling. Moving it to `design/tokens/` is out of scope.
- **Consequences:** The rule "no hard-coded design values" applies to new UI (here only small texts and states).

## ADR-005: Shared library with ports and adapters
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** App code uses the ports of `mi-common-libs` (`@mi/*`). Providers are chosen by configuration (`DB_DRIVER`, `MAIL_PROVIDER`, `STORAGE_PROVIDER`). Wishes for new ports or provider features go to `inbox.md`; this project never changes the library.
- **Consequences:** This change implements the decision for auth, DB, mail, storage and HTTP. Modules the library does not cover yet (activity log, backup, uploads validation …) stay app code.

## ADR-006: Database Postgres with Drizzle
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** **(existing)** Drizzle ORM + drizzle-kit, migrations generated into `drizzle/`. Postgres on Supabase through `pg` (node-postgres) for development, preview and production; PGlite for tests, browser tests and an empty local instance. Connection handling comes from `@mi/db`, the schema stays app-owned (auth tables from `@mi/auth/schema` plus app columns).
- **Consequences:** No migration is expected from the switch. `drizzle-kit generate` producing an empty diff is a success criterion; a non-empty diff stops the work and becomes its own ticket.

## ADR-007: Authentication with Better Auth
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** **(existing)** Better Auth with the Drizzle adapter in the same database, now created through `@mi/auth` `createAuth`. Supabase is used as Postgres and storage only.
- **Consequences:** `better-auth` is pinned exactly to the version the library tests (ADR-012).

## ADR-008: Hosting on Vercel, data on Supabase, mail through Brevo
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** **(existing)** Web on Vercel (preview and production). Supabase hosts Postgres and Storage: one development project shared by local development and preview, one production project. Brevo sends mail in all three environments.
- **Consequences/costs:** see `architecture.md` section 9. Vercel must fetch the private library repository (ADR-015).

## ADR-009: Tests
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** **(existing)** Vitest 4 (unit, component, API, DB on PGlite) and Playwright (Chromium + WebKit, PGlite, local storage, console mail).
- **Consequences:** Live tests against Supabase/Brevo are not part of the hooks; the manual check covers them (spec section 4).

## ADR-010: Git local, push by the developer
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** Agents commit locally on ticket branches off `feature/mi-common-libs-integration`. Push, merge to `main` and tags are done by the developer.

## ADR-011: Versioned git hooks without extra dependency
- **Status:** accepted
- **Date:** 2026-12-08
- **Decision:** Kit hooks in `.githooks/`. They pick the package manager from the lockfile, so they switch to pnpm automatically once `pnpm-lock.yaml` replaces `package-lock.json`.
- **Consequences:** The app has no `lint` script, so the hooks skip lint (spec: no lint setup in this change).

## ADR-012: Consume mi-common-libs as a pinned git submodule
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Decided in the spec (F-01, F-02); recorded here with the details from the library's `docs/consuming.md`.
- **Decision:**
  - Submodule `libs/mi-common-libs` with an https URL, checked out at tag `v0.1.0`.
  - Workspace entry `libs/mi-common-libs/packages/*`, dependencies `"@mi/<pkg>": "workspace:*"`.
  - The packages ship TypeScript sources: `transpilePackages` in `next.config.mjs`.
  - Peers pinned exactly to the library's tested versions: `better-auth` 1.7.29 (today `^1.7.10`), `drizzle-orm` 0.45.4.
  - `pg` and `@electric-sql/pglite` stay within the library's peer ranges.
  - The pnpm version is the one in the library's `packageManager`, recorded in the app's `package.json`.
  - `node libs/mi-common-libs/scripts/mi-check-deps.mjs` must pass.
- **Alternatives:** npm `file:` dependencies: not possible, because the packages depend on each other via `workspace:*`. Published packages: the library is not published.
- **Consequences:** A library update means checking out a newer tag, refreshing the copied Vercel script (ADR-015), running the duplicate check and all tests. Clones need `--recurse-submodules`.

## ADR-013: App-specific auth behaviour through the library's extension points
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Today `src/lib/auth/index.ts` configures Better Auth directly with app hooks. `createAuth` owns the Better Auth options and offers `hooks.validateProfile`, `hooks.onEvent`, `plugins`, `mails` and `defineAuthTables({ extraUserColumns })`. Its own hardening (account lock, lockout, enumeration protection) always runs first.
- **Decision:**
  - The `user` table is built from `defineAuthTables`, with `deletedAt` and `showNameOnPublicPatches` as extra columns.
  - "Name already taken" (`NAME_TAKEN`) runs in `validateProfile`.
  - Activity-log entries for sign-up, sign-in, sign-out, password change and failed sign-in come from `onEvent`.
  - Everything else goes into **one** app plugin (`patch-registry-auth`) passed via `plugins`: blocking sign-up until the owner exists (`SETUP_REQUIRED`), the rule that the picture cannot be set through update-user, the `showNameOnPublicPatches` user field, and any activity detail the events do not carry. Example: today's failed sign-in entry uses the e-mail address.
- **Alternatives:** Wrap or patch `createAuth`: it would bypass the library's hardening order. Change the library: excluded by the spec.
- **Consequences:**
  - The app's auth module shrinks to configuration plus one plugin and two hooks.
  - If a behaviour cannot be reached this way, it is reported to the developer and noted in `inbox.md`, not reproduced by circumventing the library.
  - `onEvent` runs inline, so activity writes stay short.

## ADR-014: Deferred auth mails with Next.js `after()`
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** `createAuth` sends mails through `defer`. The library docs suggest `waitUntil` from `@vercel/functions`, which would be a new dependency. Next.js offers `after()` from `next/server`. It runs work after the response and uses the platform's `waitUntil` on Vercel.
- **Decision:** `defer: (task) => after(task)`. No new dependency.
- **Alternatives:** `@vercel/functions` `waitUntil` (new dependency, Vercel-only); the default `queueMicrotask` (Vercel may cut the mail off).
- **Consequences:** `after()` must be called inside a request scope. The auth route handler is one. A test pins that the mail task is handed to `after()`. The preview check confirms that mails arrive.

## ADR-015: Vercel build with the copied submodule fetch script
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Vercel does not fetch private submodules (spec F-12). The library provides `scripts/vercel-fetch-submodule.sh` for this. Vercel also has to run the same pnpm version as the developer.
- **Decision:**
  - Copy the library script to `scripts/vercel-fetch-submodule.sh`. A test compares it with the submodule's copy, so a library update cannot leave it stale.
  - Install Command: `bash scripts/vercel-fetch-submodule.sh && pnpm install`.
  - Token: `MI_LIBS_GITHUB_TOKEN`, a fine-grained PAT with read-only access to this repository's contents and an expiry date.
  - pnpm version from `packageManager` via Corepack. If Vercel needs a switch for that (currently `ENABLE_EXPERIMENTAL_COREPACK=1`), the ticket verifies it on a preview and the developer sets it.
- **Alternatives:** Making the library public: a decision outside this project. Vendoring the library sources: loses the pinned history.
- **Consequences:** The developer has to rotate the token before it expires. Install takes longer (submodule fetch, workspace dev dependencies).

## ADR-016: App-side configuration, guards and response bodies
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Decided in the spec (F-05 to F-11, section 9). Recorded so tickets need not decide again.
- **Decision:**
  - **Configuration:** the app reads configuration through the library's `read*Config` functions and adds only what the library leaves to the app:
    - On Vercel previews, the auth base URL comes from `VERCEL_URL`. It overrides `baseUrl` in the config passed to `createAuth`, as today.
    - `clientIpHeader` comes from `readHttpConfig` (`x-real-ip` on Vercel).
    - The sender name is "CV Patch Registry" through `MAIL_FROM_NAME`.
    - Storage `contentTypes` add `svg`, `mp3` and `m4a`. The SVG sanitizer stays in front of uploads.
    - The DB guard stays in the app: no PGlite on Vercel, `DATABASE_URL` required for Postgres.
    - `forgotPasswordUrl` points to the app's reset page.
  - **Response bodies:** routes keep today's bodies. Where a library helper returns its own error response or code, the app maps it to today's body.
  - **Env variables:** switch hard to the library's names, with no fallback to old names.
- **Consequences:** The env changeover table in `spec.md` section 10 is what the developer applies. `.env.example` changes together with the code that reads the new names.

## ADR-017: Leave out `@mi/testing` in this change
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** `@mi/testing` (spec: Should) needs `vitest ^5`. The app uses Vitest 4. Using it means a Vitest major upgrade across 142 test files, which the brief does not ask for.
- **Decision:** Do not use `@mi/testing` now. Note "Vitest 5 upgrade, then `@mi/testing` contracts" in `inbox.md`.
- **Alternatives:** Upgrade Vitest within this change. Rough cost: 1 ticket, possibly 1–2 extra build rounds. Non-blocking.
- **Consequences:** The app keeps its test helpers. Nothing blocks the integration.

## ADR-018: Sign-in activity entries come from the app plugin
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** Amends the ADR-013 bullet "Activity-log entries for sign-up, sign-in, sign-out, password change and failed sign-in come from `onEvent`". `onEvent` fires `sign-in` only for `/sign-in/email`, while every new session is recorded (also after sign-up and the verification link), and `sign-in-failed` carries no e-mail address to find the account (T-019).
- **Decision:** Sign-in and failed sign-in entries come from the app plugin `patch-registry-auth`, not from `onEvent`. Sign-up, sign-out and password change stay with `onEvent`. A password reset is recorded by the plugin too, as its event has no user (covered by ADR-013's "detail the events do not carry").
- **Alternatives:** `onEvent` only: entries would be missing. Changing the library: excluded by the spec.
- **Consequences:** The plugin adds a `session.create.after` database hook through its `init`. The rest of ADR-013 stays. Accepted deviation (Q-003, 2026-12-08, recorded here instead of `spec.md` section 9): sign-in attempts refused during the library's lockout (429) get no activity entry, so the log does not fill up during an attack; the pattern of the five failed attempts stays visible.

## ADR-019: Browser-shared role list stays in the app
- **Status:** accepted
- **Date:** 2026-12-08
- **Context:** T-014 AC3 and the module mapping in `architecture.md` take the three roles from `defineRoles`. It is exported only from the `@mi/auth` root; importing it in `src/lib/auth/roles.ts`, which the browser loads too, put server code into the client bundle (1684 KB → 2144 KB, measured in T-014).
- **Decision:** `roles.ts` names the three roles itself, type-pinned to `DEFAULT_ROLES` and tested against `defineRoles()`. The server access check uses `defineRoles`. Revisit once the library has a browser-safe roles export.
- **Alternatives:** wait for a library patch release (blocks T-014 and the tickets after it); import from the root (server code in the browser).
- **Consequences:** The list exists twice; the type and a test catch drift. `architecture.md` stays unchanged.
