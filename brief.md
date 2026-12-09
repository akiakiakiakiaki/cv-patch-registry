<!-- PROJECT-OWNED. Filled in by you. Bullet points are enough, any language. Example: examples/booking-app/brief.md in the kit repo. -->
# Brief: Patch Registry

**Project type:** app
**Project mode:** adopted (existing repository; describe the change, not the whole product)

## What is it about?
Patch Registry (Next.js, Vercel) stores synthesizer patches and synth panels for guests and accounts. Its general building blocks (auth, DB, mail, storage, HTTP helpers) were extracted into the shared library mi-common-libs (release v0.1.0). This change replaces the app's own versions with the library: clean, simple, without detours.

## For whom?
The developer (maintenance: one shared implementation instead of copies). Users must not notice any change.

## Scope
### Must
- Add mi-common-libs as a git submodule (`libs/mi-common-libs`, pinned to tag `v0.1.0`) and consume its `@mi/*` packages as described in its `docs/consuming.md`.
- Switch from npm to pnpm (the library's packages depend on each other via `workspace:*`).
- Replace the app's own modules with `@mi/core`, `@mi/http`, `@mi/mail`, `@mi/storage`, `@mi/db`, `@mi/auth`, `@mi/next`, following the library's `docs/migration-map.md` and the checklist `docs/integration/patch-sheet.md` (patch-sheet is the former folder name of this app).
- Keep app-specific parts in the app: first-run setup, starter pack, synths, patches, activity log, i18n texts, UI. The first-run setup keeps working with the library (sign-up blocked until the owner exists).
- Delete the app's obsolete modules only after the integration works: all tests green, manual check done.
- Vercel deployment keeps working (private submodule fetch, see `docs/consuming.md` → Vercel).

### Nice to have
- Use `@mi/testing` helpers where they replace app test helpers 1:1.

### Explicitly not
- No new features, no UI redesign, no change of the patch/layout data formats.
- No changes to mi-common-libs from this project. If the library needs a change, note it in `inbox.md`.

## Platforms
Apps: - [x] web mobile  - [x] web desktop  (now, unchanged)

## Design
Unchanged.

## Constraints
- Hosting/requirements: Vercel + Supabase (Postgres, Storage), Brevo for mail; PGlite locally. Environment variable names may change where the library uses other names; list every rename so the developer can update local env files and Vercel.
- API contracts: unchanged except the documented sign-up response of the library (`{ "status": "verification-sent" }`, enumeration protection); the app's own forms are adapted.
- Database: no data loss; the library's auth tables match the existing ones (migration map: no migration expected). Any needed migration is a separate ticket.
- Existing systems/code: this repository is the baseline. mi-common-libs (`~/code/mi-common-libs`) is read-only from here.
- Work happens on the branch `feature/mi-common-libs-integration`; merge to `main` after `/security-check` and the developer's manual test, including a Vercel preview.
- Budget/cost frame: free tools and the existing Claude Pro plan; effort profile `lean`.

## Other
- The library's docs to read first: `README.md`, `docs/consuming.md`, `docs/migration-map.md`, `docs/integration/patch-sheet.md`.
