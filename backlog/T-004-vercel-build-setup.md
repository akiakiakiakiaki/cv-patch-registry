---
id: T-004
title: Vercel build fetches the private library submodule
type: chore
status: ready
epic: E-00
priority: P1
complexity: S
model: sonnet
areas: [infra, security]
platforms: [web]
depends_on: [T-003]
requires_approval: false
desktop_enhancement: false
---

## Goal
As the developer I want Vercel to build the app with the private library so that previews and production keep deploying.

## Context
- Spec: F-12
- Architecture/ADR: ADR-015; library `docs/consuming.md` → Vercel

## Acceptance criteria
1. **Given** the repo **When** set up **Then** `scripts/vercel-fetch-submodule.sh` is a byte-identical copy of `libs/mi-common-libs/scripts/vercel-fetch-submodule.sh`.
2. **Given** a unit test **When** the copy and the submodule's script differ **Then** the test fails with a message naming both paths.
3. **Given** this ticket **When** done **Then** its section "Developer steps" lists, for the developer: create the fine-grained PAT (this repo only, Contents read-only, expiry date), set `MI_LIBS_GITHUB_TOKEN` for Preview and Production, set the Install Command `bash scripts/vercel-fetch-submodule.sh && pnpm install`, and how to verify the pnpm version on the first preview build (Corepack switch only if Vercel needs it).
4. No secret value appears in any file.

## Test plan
- Unit: `tests/unit/vercel-fetch-script.test.ts` (compare both files).
- Manual (developer, later milestone): preview build succeeds.

## Implementation notes
- The developer pushes and configures Vercel; agents only prepare files and steps.
- Fill the "Developer steps" section below when implementing.

## Developer steps
_(filled by the implementer)_

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
