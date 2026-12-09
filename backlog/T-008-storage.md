---
id: T-008
title: Use @mi/storage for upload providers and response headers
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
As a user I want uploads (panels, avatars, samples) to keep working exactly as before while the app uses `@mi/storage` underneath.

## Context
- Spec: F-03, F-09
- Architecture: module mapping row `storage/*`; port table "Storage"
- Variables: `STORAGE_LOCAL_DIR` (new, required for `local`), `SUPABASE_SERVICE_ROLE_KEY` removed (only `SUPABASE_SECRET_KEY`); `STORAGE_PROVIDER` must be set explicitly.

## Acceptance criteria
1. **Given** `getStorage()` **When** called **Then** it returns a provider from `createStorage` with `contentTypes` = library defaults plus `svg`, `mp3`, `m4a` (each with today's MIME type).
2. **Given** an SVG upload **When** stored **Then** the app's SVG sanitizer still runs before the provider.
3. **Given** a local upload served from `/assets/uploads/*` **When** fetched **Then** headers are at least today's (`X-Content-Type-Options: nosniff` and today's CSP for every file), plus the library's per-type headers.
4. **Given** an mp3/m4a sample **When** played in the patch view **Then** playback works (check the library's `Content-Disposition: attachment` for non-images does not break `<audio>`; if it does, keep today's headers for audio and note it in `inbox.md`).
5. **Given** existing storage keys in the DB **When** read **Then** they resolve unchanged (no key migration).
6. **Given** callers that use `put(bytes, extension)` **When** switched **Then** they keep working via a thin mapping in the wiring, not by changing every caller.
7. **Given** `scripts/migrate-local-uploads-to-supabase.mjs` **When** read **Then** it uses `SUPABASE_SECRET_KEY` only; `playwright.config.ts` and `.env.example` use the new names (`STORAGE_LOCAL_DIR`).

## Test plan
- Unit: config (local needs `STORAGE_LOCAL_DIR`, Vercel rejects local), content types incl. svg/mp3/m4a, header set per type.
- Existing upload/asset/avatar/backup tests green (backup restore uses `putAt` and `uploadTarget`).
- E2E: existing patch-editing spec (uploads) green.

## Implementation notes
- Obsolete app modules stay in place until T-018 deletes them; after this ticket no production code imports them (tests that pin the old module may stay until T-018).
- Never edit `libs/mi-common-libs`. Library gaps → `inbox.md`, and report them.
- Environment variable renames: change code, `playwright.config.ts`, scripts and `.env.example` (names only) together; no fallback to old names (ADR-016).
- Today's local directory is `public/assets/uploads`; set `STORAGE_LOCAL_DIR` accordingly in e2e and document it, so local URLs stay `/assets/uploads/...`.
- The `next.config.mjs` header rule for `/assets/uploads/:path*` stays app config.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
