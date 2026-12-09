---
id: T-011
title: Create auth through @mi/auth (configuration, route, verification modes)
type: change
status: in_progress
epic: E-01
priority: P1
complexity: M
model: auto
areas: [auth, security, api]
platforms: [web]
depends_on: [T-005, T-006, T-007, T-010]
requires_approval: false
desktop_enhancement: false
---

## Goal
As a user I want sign-up, sign-in, sign-out and password reset to work as before while the server uses `@mi/auth`. App-specific rules (setup lock, names, activity log, user field) follow in T-019.

## Context
- Spec: F-03, F-04, F-05, F-07, F-08, section 9 (accepted deviations: lockout, sign-in rate limit, name rules, enumeration-safe sign-up)
- Architecture/ADR: ADR-007, ADR-013, ADR-014, ADR-016; architecture section 5; library `docs/auth.md`
- Today: `src/lib/auth/index.ts`, `src/app/api/auth/[...all]/route.ts`

## Acceptance criteria
1. **Given** `getAuth()` **When** created **Then** it calls `createAuth` with the app DB, the T-010 tables, the T-007 mailer, `readAuthConfig`, `appName` "CV Patch Registry", `clientIpHeader` from `readHttpConfig`, and `defer: (task) => after(task)` (`after` from `next/server`).
2. **Given** a Vercel preview (`VERCEL=1`, `VERCEL_ENV=preview`, `VERCEL_URL` set) **When** auth is created **Then** `baseUrl` is `https://<VERCEL_URL>` (as today); otherwise `BETTER_AUTH_URL`.
3. **Given** `AUTH_REQUIRE_EMAIL_VERIFICATION=true` **When** signing up **Then** the answer is `{ "status": "verification-sent" }` for new and existing addresses; **given** `false` **Then** sign-up works as today without verification.
4. **Given** `NODE_ENV=production` and no `HTTP_CLIENT_IP_HEADER` **When** auth starts **Then** it fails with `CONFIG_INVALID` (library), and `playwright.config.ts` sets the header for the browser tests.
5. **Given** a deactivated account **When** it signs in **Then** `ACCOUNT_DISABLED` (library behaviour; the UI message is unchanged).
6. **Given** the catch-all route **When** called **Then** it uses `authRouteHandlers` from `@mi/next`.

## Test plan
- API tests (PGlite): criteria 3 and 5, with verification on and off.
- Unit: preview base URL, `defer` hands the task to `after()` (mocked `next/server`).
- Existing auth tests green except those pinning app rules that T-019 restores (setup lock, name taken, picture rule, activity entries); mark them `skip` with a pointer to T-019 rather than deleting them. `e2e/auth.spec.ts` runs after T-019.

## Implementation notes
- From the T-003 review: the app and `libs/mi-common-libs/packages/{auth,next}` resolve separate physical copies of `better-auth` (same version), and `packages/next` its own `next` copy (peer variants). Prove a session read and cookie write through `@mi/next` against a production build (e2e); if `next/headers` or `instanceof` fails across copies, dedupe the peer variants without editing the library.
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- Mail texts: T-012 owns all auth mail texts and `forgotPasswordUrl`; until then the library defaults are acceptable on this branch.
- Keep T-019 in mind: leave a clear place for `plugins` and `hooks` in the options.
- `onEvent` runs inline: keep activity writes short.
- If a current behaviour cannot be reached through `hooks`/`plugins`, stop that part, report it and note it in `inbox.md` (ADR-013); do not wrap or bypass `createAuth`.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
