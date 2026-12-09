---
id: T-005
title: Use @mi/core for utilities and profile rules
type: change
status: blocked
epic: E-01
priority: P1
complexity: S
model: sonnet
areas: [auth]
platforms: [web]
depends_on: [T-003]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the general utilities and name/password rules from `@mi/core` so that they exist only once.

## Context
- Spec: F-03, section 9 (stricter name rules accepted)
- Architecture: section 2 "Module mapping" (row `users/profile-rules.ts`, `utils/*`)

## Acceptance criteria
1. **Given** callers of `utils/obscured-email`, `utils/user-agent`, `utils/objects`, `utils/noop` **When** switched **Then** they import `obscureEmail`/`revealEmail`, `describeUserAgent`, `withOptional`, `NOOP` from `@mi/core`.
2. **Given** `MIN_PASSWORD_LENGTH`, `MAX_PASSWORD_LENGTH`, `MAX_NAME_LENGTH`, `displayNameProblem` **When** used by the app (forms, setup, auth) **Then** they come from `@mi/core/rules`.
3. **Given** a profile change with `image` **When** checked **Then** it is still refused (app rule stays in the app); `NAME_TAKEN` stays an app code.
4. **Given** a display name with a zero-width or control character **When** submitted in the client form **Then** the form shows the existing "invalid name" message (same text as for blank names).

## Test plan
- Unit: existing tests for these helpers run against the library exports or are replaced by tests of the app-only rules (picture rule).
- Unit: name with zero-width character is rejected client-side.
- Full unit run via `test-runner`.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- `displayNameProblem` returns codes in the library; map them to today's UI messages where the UI shows them.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
