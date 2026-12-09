---
id: T-006
title: Use @mi/http for origin check, body limits and client address
type: change
status: ready
epic: E-01
priority: P1
complexity: M
model: auto
areas: [api, security]
platforms: [web]
depends_on: [T-003]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the HTTP helpers from `@mi/http` so that request hardening exists once, while API responses stay as they are.

## Context
- Spec: F-03, F-08, section 9 (response bodies unchanged)
- Architecture/ADR: ADR-016; module mapping row `http/*`
- New variable: `HTTP_CLIENT_IP_HEADER` (spec section 10 table)

## Acceptance criteria
1. **Given** a cross-origin mutating request **When** a route checks it **Then** the library decides, and the response is today's `403 {"error":"forbidden"}`.
2. **Given** a body over the route's limit or invalid JSON **When** read **Then** the library reads it, and each route answers with today's status and body.
3. **Given** `HTTP_CLIENT_IP_HEADER=x-real-ip` **When** the app counts attempts per client (setup token lockout, other per-address uses) **Then** the address comes from `readHttpConfig` + `clientAddress` and only that header is read.
4. **Given** `HTTP_CLIENT_IP_HEADER` is unset outside production **When** requests arrive **Then** the app still works (address `unknown`).
5. **Given** `.env.example` **When** read **Then** it names `HTTP_CLIENT_IP_HEADER` with a comment (Vercel: `x-real-ip`).

## Test plan
- Unit/API: existing tests for origin rejection, size limits and invalid JSON stay green unchanged (they pin the bodies).
- Unit: client address from the configured header only; a forged `x-forwarded-for` is ignored when the header is `x-real-ip`.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- Mapping of library results to today's bodies sits in one place in `src/lib/http` (no per-route duplication).
- `patch-responses` and `setup-responses` stay app code.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
