---
id: T-015
title: Decide on library admin actions for role change and deactivation
type: spike
status: in_progress
epic: E-01
priority: P2
complexity: S
model: sonnet
areas: [auth]
platforms: [web]
depends_on: [T-014]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want to know whether `changeUserRole` and `setUserDisabled` from `@mi/auth` can replace the app's own updates without changing who may do what.

## Context
- Spec: F-03; architecture module mapping row `users-repository`, `users/user-admin`, `domain/policy`; assumption "admin user management keeps the app's own policy"
- Library differences: admin self-demotion allowed, `ADMIN_ACTION_BUSY`, `LAST_OWNER`, `SELF_ACTION`

## Acceptance criteria
1. **Given** the app's policy (`canManageUser`, `canChangeRole`) **When** compared with the library rules **Then** the ticket records for each case (self, peer admin, owner, user) whether both allow the same.
2. **Given** the comparison **When** identical behaviour is possible by calling the library action only after the app policy allowed it **Then** `changeUser` uses the library actions for role and active state, with activity log entries unchanged; else the app keeps its updates and the ticket says why.
3. **Given** `ADMIN_ACTION_BUSY` **When** returned **Then** the admin API answers with a retryable error in today's body format (only if the library actions are adopted).

## Test plan
- Existing admin API and `e2e/admin.spec.ts` green.
- Unit (if adopted): busy error mapping.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
