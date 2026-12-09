---
id: T-007
title: Use @mi/mail for mailer, configuration and providers
type: change
status: ready
epic: E-01
priority: P1
complexity: S
model: auto
areas: [api, infra]
platforms: [web]
depends_on: [T-003]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want mail sending through `@mi/mail` so that providers and configuration exist once, with the same mails reaching users.

## Context
- Spec: F-03, F-06 (sender name stays "CV Patch Registry")
- Architecture: module mapping row `mail/*`; port table "Mail"
- New variable: `MAIL_ALLOW_DEV_PROVIDER`

## Acceptance criteria
1. **Given** `getMailer()` **When** called **Then** it returns a mailer from `createMailer(readMailConfig(...))`; app templates, owner/admin notifications and their callers are unchanged.
2. **Given** `MAIL_FROM_NAME` unset **When** a mail is built **Then** the sender name is still "CV Patch Registry" (app default passed to the library or set explicitly; documented in `.env.example`).
3. **Given** `NODE_ENV=production` with console mail **When** the browser tests start (`next start`) **Then** they still work: `playwright.config.ts` sets `MAIL_ALLOW_DEV_PROVIDER=true`.
4. **Given** a mail to several admins **When** sent **Then** `mailEach` reports per recipient and behaviour matches today (one failure does not stop the others, if that is today's behaviour; otherwise today's behaviour wins).

## Test plan
- Unit: mailer config (console default outside production, Brevo needs key, sender name default) using the library's `MemoryMailProvider`.
- Existing mail tests updated to the library types; e2e green.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- Brevo: the library injects `fetch`; no network in unit tests.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
