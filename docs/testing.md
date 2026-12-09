<!-- KIT-OWNED -->
# Test strategy

## Levels
| Level | Tool | What | When it runs |
|---|---|---|---|
| Unit | Vitest | logic, port/adapter contracts with fakes | every ticket |
| Component | Vitest + Testing Library | component behaviour, states (loading/empty/error) | every UI ticket |
| Integration | Vitest + PGlite or a real test DB | repositories, migrations, server-side auth flows | tickets with `db`/`auth`/`api` |
| Adapter contract | shared suite per port | **every** adapter implementation meets the same contract | on adapter changes |
| E2E (mock) | Playwright + mock data (MSW or similar) | user flows, deterministic | every ticket with a user flow (apps) |
| E2E (real) | Playwright against test DB/staging | flows against real services, non-destructive | epic end, before a demo (apps) |
| Screens | Playwright screenshots | mobile/desktop × light/dark | `/demo-check`, UI epic end (apps) |
| Native (later) | XCTest/XCUITest, Compose UI Test, Maestro | platform behaviour, mobile E2E | once native is active |

Libraries: unit, integration and contract tests plus a consumer example that runs as an integration test; no UI levels.

## Usability (in E2E/component tests, apps)
- Playwright projects: `mobile` (e.g. iPhone/Pixel emulation with touch) and `desktop` (1280×800).
- Per screen flow at least: no horizontal scrolling on mobile, touch targets ≥ 44/48, navigation correct per breakpoint.
- Accessibility: `@axe-core/playwright` on every main screen (free).
- Keyboard: tab order and visible focus on desktop.
- Full matrix (viewport × theme) only at milestones; day to day `mobile` + `desktop` light.

## Test data
- **Mock:** fixed fixtures in the repo, no real personal data.
- **Local/CI:** PGlite or local Postgres, freshly migrated + seeds before each run. Resetting is allowed here.
- **Real test DB (e.g. a Supabase test or dev project), non-destructive:**
  - every test run creates a run ID; all created data carries it (prefix, tenant or column)
  - clean up only the run's own data (`afterAll`), never truncate tables
  - no schema changes from inside tests; prefer a separate schema/role for tests
  - a suite that must create tables (e.g. a migration test in the test schema) **leaves the schema as it found it**: drop what it created in `afterAll`, not only before the run. Otherwise the next suite trips over leftovers
  - suites that share a schema or fixed table names run **one after another** (e.g. `fileParallelism: false`, one workspace at a time)
  - cleanup in `finally`/`afterAll` must not hide the original error (tolerate missing tables, rethrow the first error)
  - read-only smoke tests against staging are allowed, writing ones only with a run ID
- **Never** production credentials in an environment an agent can reach.
- Live tests against real services are opt-in (environment variables) and never run in git hooks.
- Live tests **skip with a clear message** (not fail) when their variables are missing or the target is unreachable or paused (e.g. a free Supabase project after a week without activity). They fail only for real errors once connected.
- A guard checks the target before any write (expected host/project, test schema/role) and aborts with an explicit error otherwise; never weaken it to make a run pass.
- **Only the developer runs live tests** (`test:live`; blocked for agents by `guard-bash.mjs`). Agents ask for a run in `questions.md`.
- If live tests need the developer's local env file, load it only for the live-test script (e.g. `node --env-file-if-exists=.env.local`), never for regular tests or hooks. Agents never read it.

## Adapter contract tests
Every port of the library has a suite `describe<Port>Contract(createAdapter)`. Every implementation (e.g. Postgres, PGlite; Brevo, SMTP, console) runs it. New adapter = suite green, otherwise not done.

## Build cache
Task runners like Turborepo replay cached results when a package's own files did not change. A test that reads files **outside its package** (repo-wide checks of configs, hooks, scripts) can then stay green from cache although it fails. Give such a test task its real `inputs` or turn caching off for it (`cache: false`). When in doubt, run with `--force` before a release.

## Definition of Done (tests)
- Acceptance criteria are covered by tests.
- Lint, typecheck, affected tests green (`node scripts/check.mjs`; it adds E2E when UI paths changed).
- No skipped tests without a ticket reference.
