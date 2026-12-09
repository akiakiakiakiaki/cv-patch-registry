---
id: T-019
title: App auth rules through the library's extension points
type: change
status: in_progress
epic: E-01
priority: P1
complexity: M
model: auto
areas: [auth, security]
platforms: [web]
depends_on: [T-011]
requires_approval: false
desktop_enhancement: false
---

## Goal
As a user I want the setup lock, the name rules, the profile settings and the activity log to behave as before on top of `@mi/auth`.

## Context
- Spec: F-04, section 9
- Architecture/ADR: ADR-013 (one app plugin `patch-registry-auth`, `validateProfile`, `onEvent`); library `docs/auth.md`, `AuthHooks` in `packages/auth/src/hooks.ts`
- Today: hooks and `databaseHooks` in `src/lib/auth/index.ts`, `src/lib/activity/auth-activity.ts`

## Acceptance criteria
1. **Given** no account exists **When** `POST /api/auth/sign-up/email` **Then** 403 with code `SETUP_REQUIRED` (app plugin).
2. **Given** a taken display name **When** signing up or updating the profile **Then** 400 `NAME_TAKEN` (`validateProfile`); **given** `image` in update-user **Then** refused as today (app plugin).
3. **Given** a session **When** read **Then** the user carries `role`, `disabledAt` and `showNameOnPublicPatches`; `showNameOnPublicPatches` is not writable through update-user.
4. **Given** sign-up, sign-in, failed sign-in, sign-out, password change and reset **When** they happen **Then** the activity log gets the same entries as today (incl. the e-mail detail on failed sign-in) and owner notifications still go out.
5. **Given** a sign-in after a password change **When** the session is created **Then** it is not recorded twice (today: the change is recorded, not the new session).
6. **Given** the tests T-011 skipped **When** this ticket is done **Then** they run again and are green.

## Test plan
- API tests (PGlite): criteria 1–5, with verification on and off where relevant.
- `e2e/auth.spec.ts`, `e2e/activity.spec.ts`, `e2e/settings.spec.ts` green.

## Implementation notes
- From the T-011 review: AC4 also covers the `account.profile` entry on `/update-user` (display name change); write it from the app plugin and cover it with an API test.
- From the T-011 review: `onEvent` cannot deliver everything AC4 needs: `sign-in` fires only for `/sign-in/email` (today every new session is recorded, incl. auto sign-in after sign-up and after the verification link), and `password-changed` with method `reset` has no `userId`. Use the app plugin for these and test sign-up auto sign-in, verification-link sign-in and an owner's password reset.
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them.
- Never edit `libs/mi-common-libs`. If a current behaviour cannot be reached through `hooks`/`plugins`, stop that part, report it and note it in `inbox.md` (ADR-013); do not wrap or bypass `createAuth`.
- `onEvent` runs inline: keep activity writes short.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
