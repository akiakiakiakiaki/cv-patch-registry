---
id: T-013
title: Sign-up and sign-in forms handle the library's responses
type: change
status: in_progress
epic: E-01
priority: P1
complexity: M
model: auto
areas: [ui, auth]
platforms: [web]
depends_on: [T-019]
requires_approval: false
desktop_enhancement: false
---

## Goal
As a user I want clear feedback on sign-up and sign-in so that the new library responses look the same as before to me.

## Context
- Spec: F-05, section 9
- Today: `src/components/auth-forms/AuthForm.tsx`, `VerificationSent`, i18n messages

## Acceptance criteria
1. **Given** verification on **When** sign-up answers `{ "status": "verification-sent" }` **Then** the form shows today's "verification sent" view without reading `user` from the response; guest patches still move into the account at its first sign-in.
2. **Given** verification off **When** sign-up succeeds **Then** the user is signed in as today.
3. **Given** sign-in answers 429 `TOO_MANY_ATTEMPTS` (lockout or rate limit) **When** shown **Then** the existing "too many attempts" message appears.
4. **Given** sign-up or profile change answers `INVALID_NAME` or `NAME_TAKEN` **When** shown **Then** today's name messages appear; `SETUP_REQUIRED` and `ACCOUNT_DISABLED` keep their messages.
5. **Given** mobile and desktop **When** the forms render **Then** layout is unchanged (no new UI beyond messages).

## Test plan
- Component: AuthForm for verification-sent, 429, INVALID_NAME, NAME_TAKEN (loading/error states covered as today).
- E2E: `e2e/auth.spec.ts` green on chromium and webkit; one sign-up case with verification on if the e2e setup allows a second server config, otherwise covered by the component test (note it).

## Implementation notes
- From the T-011 review: choose the "verification sent" view from the `verification-sent` response, not from the public env flag: in production the server requires verification when `AUTH_REQUIRE_EMAIL_VERIFICATION` is unset, while the form reads an unset `NEXT_PUBLIC_` flag as off.
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- API calls stay via `authClient` (now `@mi/auth/client` or the app wrapper around it).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
