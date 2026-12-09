<!-- KIT-OWNED. Default decisions. /architect adopts them as "accepted" unless the spec speaks against them. For project type "library", ADR-002, -003, -004 and -008 do not apply. -->
# Default decisions

## ADR-001: Monorepo with pnpm and Turborepo
- **Decision:** pnpm workspaces + Turborepo; `apps/*`, `packages/*`.
- **Consequences:** shared tooling configuration, web and native in the same repo possible. Free.

## ADR-002: Web with Next.js (App Router) and MUI (apps)
- **Decision:** `apps/web` with Next.js + MUI; theme exclusively from design tokens.
- **Consequences:** MUI runs only on the web (React DOM), not in React Native → see ADR-003.

## ADR-003: Native later with Expo, UI components with platform variants (apps)
- **Decision:** native apps (when needed) with Expo; native controls via Expo UI (SwiftUI/Jetpack Compose). Shared UI components have a shared props type and variants `*.web.tsx` (MUI) / `*.native.tsx` (Expo UI); the bundler picks at build time.
- **Consequences:** components are implemented per platform but tested against one contract. Costs only on publishing: Apple Developer Program 99 $/year, Google Play 25 $ once; EAS cloud builds have a limited free quota, local builds are free.

## ADR-004: Design tokens as the single source of styling (apps)
- **Decision:** W3C design tokens in `design/tokens/` (base + brand), Style Dictionary generates the theme for MUI and native. Light/dark from the start.

## ADR-005: Shared library with ports and adapters
- **Decision:** app code uses only ports (interfaces) of the shared library. Providers are chosen by configuration (environment variables), e.g. `DB_DRIVER=postgres|pglite`, `MAIL_PROVIDER=brevo|smtp|console`.
- **Consequences:** switching providers without app changes; new provider features are added to the port first.

## ADR-006: Database Postgres with Drizzle
- **Decision:** Drizzle ORM + drizzle-kit for migrations; Postgres (Supabase) for staging/demo, PGlite for local and test runs. Migrations only generated, pattern expand → migrate → contract.
- **Consequences:** MySQL is possible as a later stage but needs its own Drizzle schema and migrations; the app does not notice as long as it uses repository ports only.

## ADR-007: Authentication with Better Auth
- **Decision:** Better Auth with the Drizzle adapter in the same database. Supabase is used only as Postgres, not Supabase Auth.
- **Consequences:** portable across database providers; Expo client later via the Better Auth Expo integration.

## ADR-008: Hosting for demo/staging (apps)
- **Decision:** web on Vercel, database on Supabase (pooler in transaction mode for serverless, driver with `prepare: false`).
- **Consequences/costs:** ⚠️ Vercel Hobby is for private, non-commercial use only; for client projects Vercel requires Pro (about 20 $/month). Free alternative to check: Cloudflare Pages/Workers. ⚠️ Supabase Free: max. 2 projects, pauses after ~1 week of inactivity.

## ADR-009: Tests
- **Decision:** Vitest (unit/component/integration), Playwright (E2E, screens, accessibility with axe; apps), contract tests per port; native later XCTest/Compose tests/Maestro.

## ADR-010: Git local, push by the developer
- **Decision:** agents commit locally on ticket branches; push, remote and releases are done by the developer.
- **Consequences:** on GitHub Free, branch rules are not enforced in private repos; protection happens locally (hooks, deny rules).

## ADR-011: Versioned git hooks without extra dependency
- **Decision:** hooks live in `.githooks/` (POSIX sh), activated via `git config core.hooksPath .githooks` (`new-project.sh`, plus a `prepare` script in `package.json` for fresh clones). `pre-commit`: gitleaks on staged changes, lint, typecheck. `pre-merge-commit` and `pre-push`: lint, typecheck, tests. Live tests never run in hooks.
- **Consequences:** broken code does not reach main locally without CI; agents never skip hooks (blocked). No Husky/Lefthook needed. Hooks are local only; server-side protection would be CI (GitHub Actions, free minutes for private repos are limited). Hook changes are made by the developer.
