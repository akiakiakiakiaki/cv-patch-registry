---
id: T-004
title: Vercel build fetches the private library submodule
type: chore
status: in_progress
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
Do these before pushing the branch for the first preview build. Never put the token value into a file, commit, ticket or chat.

1. **Create the token.** GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   - Resource owner: the owner of the library repository.
   - Repository access: "Only select repositories", and select only `mi-common-libs` (the repository the build fetches, not this app).
   - Permissions: Repository permissions → Contents: **Read-only** (GitHub adds Metadata: read-only itself). Nothing else.
   - Set an **expiry date** (for example 90 days) and note it in your calendar.
2. **Set the variable.** Vercel → project → Settings → Environment Variables: add `MI_LIBS_GITHUB_TOKEN` with the token, for **Preview** and **Production**, marked as Sensitive.
3. **Set the Install Command.** Vercel → project → Settings → Build and Deployment → Install Command → Override:

   ```sh
   bash scripts/vercel-fetch-submodule.sh && pnpm install
   ```

   This setting applies to every branch. Until this change is merged, `main` has no such script, so a new build of `main` fails while it is set (the running deployment stays online). If you have to deploy `main` in between, switch the override off for that build.
4. **Check the first preview build log.**
   - The fetch worked: a line `mi-common-libs checked out at <commit> in libs/mi-common-libs`. The commit must match `git ls-tree HEAD libs/mi-common-libs`. A "failed to fetch git submodules" warning from Vercel's own clone step before that line is expected.
   - The pnpm version is right: the install ends with `using pnpm v12.26.0` (the version in `packageManager` of `package.json`).
   - Only if the log shows another pnpm version, or the install fails because of the pnpm version or the lockfile: add `ENABLE_EXPERIMENTAL_COREPACK=1` for Preview and Production, redeploy and check the version line again.
5. **If the fetch fails,** the log names the reason: `MI_LIBS_TOKEN_MISSING` (variable not set for that environment), `MI_LIBS_FETCH_FAILED` (token scope or expiry), `MI_LIBS_REF_MISSING` (the build has no git metadata; report this, it needs a follow-up change).

**Later:** to rotate the token, create the new one, update `MI_LIBS_GITHUB_TOKEN`, redeploy, then revoke the old one. After a library update, copy the script again (the unit test fails until you do).

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
