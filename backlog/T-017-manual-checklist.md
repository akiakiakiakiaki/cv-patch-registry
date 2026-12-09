---
id: T-017
title: Manual checklist for the developer's integration check
type: chore
status: in_progress
epic: E-02
priority: P1
complexity: S
model: auto
areas: [docs, test]
platforms: [web]
depends_on: [T-016]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want a short, safe checklist so that I can verify the integration locally and on the Vercel preview without touching existing accounts.

## Context
- Spec: F-14, section 4 "Manual check (rules)", section 9 (accepted deviations), section 11
- Assumptions: own e-mail addresses, display-name prefix `mi-int-test-`, Brevo in local and preview

## Acceptance criteria
1. **Given** `docs/manual-check-mi-common-libs.md` **When** read **Then** it starts with the rules from spec section 4 and a list of the accounts to create (display names with prefix `mi-int-test-`, the developer's own addresses not yet registered, which one gets admin rights for a step).
2. **Given** the checklist **When** followed **Then** it covers: sign-up with verification on (preview) and off (local), "already registered" mail, sign-in, wrong password until lockout, password reset, sign-out, profile name change incl. taken name, avatar upload, patch with sample upload and playback, SVG panel upload, deactivated account notice, admin role change on a test account, patch export/import, an existing account still signed in after deployment (session kept), a Vercel preview sign-in.
3. **Given** the end of the checklist **When** cleaning up **Then** it deletes only the accounts created in step 1, through the admin area (deactivate, then delete), never with SQL; existing accounts stay untouched; no backup restore; no setup trigger.
4. **Given** the first-run setup **When** checked **Then** the checklist points to the automated tests and an optional local run against an empty PGlite directory (`DB_DRIVER=pglite`, a fresh `DB_PGLITE_DIR`).
5. **Given** each step **When** read **Then** it has an expected result and a checkbox; the whole list fits about 30–45 minutes.

## Test plan
- Review only (docs). Each step names a route or screen that exists (checked by the implementer).

## Implementation notes
- The checklist covers the locked sign-in message and the privacy policy texts from T-021.
- Written in English like all repo files; the developer may ask for a German copy in chat.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
