---
id: T-012
title: Auth mails in the app's texts, including "already registered"
type: change
status: in_progress
epic: E-01
priority: P1
complexity: M
model: auto
areas: [auth]
platforms: [web]
depends_on: [T-011]
requires_approval: false
desktop_enhancement: false
---

## Goal
As a user I want auth mails in the familiar style and language, and a helpful mail when I try to register an address that already has an account.

## Context
- Spec: F-06
- Architecture/ADR: ADR-013, ADR-014; library `@mi/auth/mails` (`AuthMails`, `AuthMailTemplate`)
- Today: `src/lib/mail/mail-templates.ts` (`emailVerificationMail`, `passwordResetMail`)

## Acceptance criteria
1. **Given** a verification or reset mail **When** sent **Then** subject and body equal today's texts in German and English (locale from `Accept-Language` as today).
2. **Given** verification on and a registered address **When** someone signs up with it **Then** that address gets an "already registered" mail in German or English, in the same style as the other mails, linking to the app's forgot-password page (`forgotPasswordUrl`).
3. **Given** a mail provider error **When** an auth mail fails **Then** the request still succeeds and the library logs `AUTH_MAIL_FAILED` (no address in the log).
4. **Given** the new texts **When** reviewed **Then** they live with the other mail texts in the app (i18n), not inline in auth wiring.

## Test plan
- Unit: each template in de/en (snapshot of subject + text; HTML contains the link).
- API test: sign-up with a registered address → memory mailer received the "already registered" mail with the forgot-password URL.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- The forgot-password route: use the app's existing page path (find it in `src/app`).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
