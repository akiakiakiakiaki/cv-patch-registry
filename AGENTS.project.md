<!-- PROJECT-OWNED: belongs to the project, kit-update never touches this file. -->
# Project: Patch Registry

> Filled by the agent during `/architect` and the walking skeleton, extended as needed.
> Keep it short: only things an agent needs for *every* task.

## Language
- Chat language with the developer: **German**
- Files in the repo: English (see `AGENTS.md`)

## Effort profile
- Profile: **lean** (`lean` | `standard` | `hardened`, see `docs/process.md` → "Effort profile"). Chosen in `/kickoff`, the developer may change it any time.

## Commands
| Purpose | Command |
|---|---|
| Install | `npm install` (switch to pnpm is part of the mi-common-libs integration, ADR-012; update this table then) |
| Lint | none yet (no lint script) |
| Typecheck | `npm run typecheck` |
| Unit/component | `npm run test:run` (`npm test` starts watch mode) |
| E2E | `npm run test:e2e` |
| Build | `npm run build` |
| Generate migration | `npm run db:generate` |

## Structure
Next.js app (App Router) in `src/`: `app/` routes and API, `components/`, `lib/` (auth, db, mail, storage, http, setup, synths, instruments …), `i18n/`. Tests in `tests/` (Vitest), browser tests in `e2e/` (Playwright). Drizzle migrations in `drizzle/`. `.data/` (local PGlite) and `backups/` hold real account data: agents never read them.
`libs/mi-common-libs` (git submodule, once added) is the shared library at a pinned tag: never edit it from here; wishes for it go to `inbox.md`.

## Particulars / lessons learned
_(If an agent repeats a mistake, add a rule here. Move checkable rules into a hook later.)_

## Existing project rules (moved from the former AGENTS.md)

- TypeScript strict; no `any`.
- Do not change public API contracts.
- Keep layers separated: raw API data, cache, adapters, UI.
- Mapping belongs in adapters, not components or routes.
- Prefer minimal diffs; modify only what is necessary.
- Reuse existing utilities; no duplication.
- Logic, calculations or UI needed 2+ times: extract a shared function, hook, component or interface; tell the user.
- UI: use MUI first; combine or customize MUI components before building custom ones. Dialogs via `useConfirmDialog`, never `window.confirm/prompt/alert`.
- API calls via `src/lib/api/client.ts`, not raw `fetch` in components or hooks.
- Show synth names only via `synthName()` (`src/lib/synths/synth-name.ts`): it marks legacy synths.
- No new dependencies unless strictly necessary.
- Keep logging minimal; remove debug logs after use.
- Verify framework APIs if unsure.
- When changing existing code, update the relevant tests in the same change.
- When adding new code, add corresponding tests in the same change.
- Run all changed or newly added tests and verify that the implementation behaves as expected.

### Adding a synthesizer

- Add its versioned layout JSON and artwork under `src/lib/instrument/<id>/`.
- Add a definition and any instrument-specific switch/state adapter under `src/lib/instruments/<id>/`, then register it in `src/lib/instruments/registry.ts`.
- Use a stable slug ID and a `displayName` from the layout JSON; never reuse control IDs for different controls.
- Increase `layoutVersion` for layout revisions and `schemaVersion` for incompatible layout structure changes.
- Keep patch state in the shared patch shape. Add instrument-specific migration in adapters when required.
- Patch-library exports must carry `format`, `schemaVersion`, and `instrumentId`; reject unsupported versions or a mismatched synth, while retaining legacy Proton import support.
- Before changing a persisted patch or instrument-layout contract, check whether the change is compatible with its current `schemaVersion` or `layoutVersion`. Warn the user before proceeding with an incompatible change, state the affected data and migration/versioning options, and never silently change the contract. Once an incompatible change is approved, bump the appropriate version and add or document the required migration.
