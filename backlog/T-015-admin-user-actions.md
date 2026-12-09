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

## Comparison (AC1)
Checked against `@mi/auth` `v0.1.0`; pinned by `tests/db/user-admin-library.test.ts`. "Yes" means the actor may do it. A plain user may do nothing in both.

Activate/deactivate: `canManageUser` vs `setUserDisabled`

| Case | App | Library | Same |
|---|---|---|---|
| admin or owner on self | no | no (`SELF_ACTION`) | yes |
| admin on a peer admin | no | no | yes |
| admin on the owner | no | no | yes |
| admin on a user | yes | yes | yes |
| owner on another owner | no | yes (`LAST_OWNER` protects the last active one) | **no** |
| owner on an admin or user | yes | yes | yes |

Role change to `user`/`admin`: `canChangeRole` vs `changeUserRole`

| Case | App | Library | Same |
|---|---|---|---|
| admin on self | no | yes (keep or demote) | **no** |
| admin on a peer admin | no | no | yes |
| admin on the owner | no | no | yes |
| admin on a user | no | yes (may promote to admin) | **no** |
| owner on self | no | yes (`LAST_OWNER` protects the last active one) | **no** |
| owner on another owner | no | yes (same limit) | **no** |
| owner on an admin or user | yes | yes | yes |

The library allows everything the app allows, and more. Calling it only after the app policy therefore keeps who may do what.

## Decision (AC2)
- **Role: adopted.** `changeUser` calls `changeUserRole` after `canChangeRole`. Response and activity entry are unchanged. Differences: it re-reads the actor inside a locked transaction (an owner just deactivated or demoted to `user` gets 403), it can answer busy (AC3: 503 `{"error":"busy"}`, `Retry-After: 1`), and setting the role an account already has no longer touches `updatedAt`.
- **Accepted limit:** an owner demoted to `admin` between the session check and that transaction can still promote a user to `admin`, because the library's own rules allow it to an admin. The former app update allowed this too. No locking is added in the app; library wish in `inbox.md`.
- **Active state: not adopted, the app keeps its update.** `setUserDisabled` deletes the account's sessions; the app keeps them so it can tell the user why (`AccountDisabledNotice`). It also replaces the date of an earlier deactivation, which the app keeps. Neither can be avoided by checking the app policy first. Library wish in `inbox.md`.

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
