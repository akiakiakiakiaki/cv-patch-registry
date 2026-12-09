---
id: T-022
title: Password grant needs a validated secret; pin dompurify to a fixed version
type: bug
status: draft        # set to ready after the merge to main; do not build before (developer's decision)
epic: E-02
priority: P1
complexity: S
model: sonnet
areas: [auth, security]
platforms: [web]
depends_on: []
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want the password-grant signature to never fall back to a public literal, and the SVG sanitizer's dependency free of known advisories, so that a forged grant is impossible on every deployment and `pnpm audit --prod` is clean.

## Context
- Source: `/security-check` of 2026-12-09 (inbox entries "grantSecret() fallback" and L1). Both are behaviour from before the library integration.
- **Scheduling:** implement only **after the merge to main** (developer's decision, 2026-12-09). Until then the ticket stays `draft`.
- Scope of the fallback: `grantSecret()` in `src/lib/auth/password-grant.ts` falls back to `"local-development-backup-grant-secret"` when `NODE_ENV` is not `production`. Vercel Previews run with `NODE_ENV=production` (the fallback does not apply there), so only local and test environments without `BETTER_AUTH_SECRET` are affected. The grant guards backups, role changes and account deletion.
- L1: `isomorphic-dompurify@^4.5.0` pulls in `dompurify` below 3.5.0 (GHSA-hrxw-jjj6-2g2j, GHSA-qm7q-q8h9-jg8q). Not exploitable today: `src/lib/assets/svg-sanitizer.ts` does not use `SAFE_FOR_TEMPLATES`.
- No new dependency; `pnpm-workspace.yaml` `overrides` gets one entry (justification: advisory fix, no feature change).

## Acceptance criteria
1. **Given** no `BETTER_AUTH_SECRET` (or one shorter than 32 characters) **When** a grant is issued or checked **Then** `grantSecret()` throws, in every `NODE_ENV`; the literal is gone from the code.
2. **Given** a valid secret **When** a grant is issued and checked **Then** behaviour is unchanged (expiry, user binding, tampering rejected).
3. **Given** local development and the test suites **When** they run **Then** they set a test secret of at least 32 characters (env of the tests/dev setup, not a committed secret value for real deployments); `.env.example` names the variable only.
4. **Given** `pnpm audit --prod` **When** run **Then** it reports no `dompurify` advisory, via an override `dompurify: ">=3.5.0"` in `pnpm-workspace.yaml` (or an `isomorphic-dompurify` update if one resolves it).
5. **Given** the SVG sanitizer tests **When** run **Then** they stay green with the new `dompurify`.

## Test plan
- Unit: `password-grant` tests: missing secret throws, short secret throws, valid secret round-trips, tampered or expired grant rejected.
- Integration/E2E: existing suites run with a test secret; check which ones relied on the fallback.
- Run: `pnpm typecheck`, `pnpm test:run`, `pnpm audit --prod`.

## Implementation notes
- Prefer reading the secret from the validated auth config (`src/lib/auth/index.ts`) over a second `process.env` read, if that stays a minimal diff.
- Check `playwright.config`, Vitest setup and the local dev scripts for the missing secret; document the local variable in README only by name.
- Do not touch the grant format or header (public contract of the API).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] `pnpm audit --prod` shows no dompurify advisory
- [ ] Inbox entries for `grantSecret()` and L1 ticked and linked to T-022
- [ ] Assumptions in `assumptions.md`, no open blocking questions
