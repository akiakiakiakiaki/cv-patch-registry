<!-- PROJECT-OWNED. Approved plan. Changes require `bash scripts/approve.sh plan`. -->
# Plan: Patch Registry, integration of mi-common-libs

Project mode `adopted`, effort profile `lean`. All work runs on ticket branches off `feature/mi-common-libs-integration` (ADR-010). Users notice no change beyond `spec.md` section 9.

## E-00 Baseline
**Goal:** The existing checks run green through the kit hooks. The app runs on pnpm and has the library packages available, with behaviour unchanged. Vercel can build it.

| Order | ID | Title | Cx | Areas | Depends on |
|---|---|---|---|---|---|
| 1 | T-001 | Baseline runs green through the kit hooks | S | infra, test | - |
| 2 | T-002 | Switch the package manager from npm to pnpm | M | infra | T-001 |
| 3 | T-003 | Add mi-common-libs as pinned submodule and workspace packages | M | infra, security | T-002 |
| 4 | T-004 | Vercel build fetches the private library submodule | S | infra, security | T-003 |

## E-01 Library integration
**Goal:** Each general module uses `@mi/*` in a vertical slice, with routes, UI and tests through to the user. App-specific parts stay. The old modules remain in place until E-02 deletes them.

| Order | ID | Title | Cx | Areas | Depends on |
|---|---|---|---|---|---|
| 5 | T-005 | Use @mi/core for utilities and profile rules | S | auth | T-003 |
| 6 | T-006 | Use @mi/http for origin check, body limits and client address | M | api, security | T-003 |
| 7 | T-007 | Use @mi/mail for mailer, configuration and providers | S | api, infra | T-003 |
| 8 | T-008 | Use @mi/storage for upload providers and response headers | M | api, security | T-003 |
| 9 | T-009 | Use @mi/db for the database connection | M | db, infra | T-003 |
| 10 | T-010 | Build the auth tables from @mi/auth/schema without a migration | S | db, auth | T-009 |
| 11 | T-011 | Create auth through @mi/auth (configuration, route, verification modes) | M | auth, security, api | T-005, T-006, T-007, T-010 |
| 12 | T-019 | App auth rules through the library's extension points | M | auth, security | T-011 |
| 13 | T-012 | Auth mails in the app's texts, including "already registered" | M | auth | T-011 |
| 14 | T-013 | Sign-up and sign-in forms handle the library's responses | M | ui, auth | T-019 |
| 15 | T-014 | Session, roles and attempt counters from @mi/auth and @mi/next | M | auth, security | T-019 |
| 16 | T-015 | Decide on library admin actions for role change and deactivation | S | auth | T-014 |

T-005 to T-009 are independent of each other. T-019 has a higher number than its position because it was split off T-011 during planning.

## E-02 Changeover and release
**Goal:** One verified env changeover list, a safe manual check, then the replaced modules are deleted.

| Order | ID | Title | Cx | Areas | Depends on |
|---|---|---|---|---|---|
| 17 | T-016 | Verify the env changeover and update README and .env.example | S | docs, infra | T-004, T-006–T-009, T-012–T-015 |
| 18 | T-020 | Install a single copy of next by pinning @types/node | S | infra | T-014 |
| 19 | T-021 | Privacy policy and sign-in lockout message match the library behaviour | S | ui, auth | T-015 |
| 20 | T-017 | Manual checklist for the developer's integration check | S | docs, test | T-016 |
| 21 | T-018 | Delete the app modules replaced by the library (**requires approval**) | M | infra, auth | T-017, T-020, T-021 |

## Milestones
1. **After E-00 (developer):** Follow the "Developer steps" in T-004: create the token, set the Vercel variable and the Install Command. Then push the branch, and the preview should build. Nothing user-visible changes yet.
2. **Epic reviews** (profile `lean`: only epics with areas auth/db/security): after E-00, E-01 and E-02, one `reviewer` run over each epic's diff.
3. **After T-017 (developer):**
   - Apply the verified changeover from T-016 locally and in Vercel. Keep the old names in Vercel until production is verified.
   - Push, and run the manual check from `docs/manual-check-mi-common-libs.md` locally and on the preview.
   - Confirm in chat; that releases T-018.
4. **After T-018:** run `/security-check` over the whole branch. Critical and high findings become tickets and must be fixed before the merge.
5. **Merge (developer):** merge to `main` and deploy to production. Then remove the old variables in Vercel.
- **Demo check:** not planned. There is no UI change apart from messages; the manual check covers the forms.

## Quota estimate
- 21 tickets: 10 × S, 11 × M, 0 × L (T-020 and T-021 added during the build).
- S without auth/security runs on haiku; S with auth/security, and all M, run on sonnet. That means 4 × haiku and 15 × sonnet implementer runs.
- On top: 3 epic reviews (sonnet) and 1 `/security-check` (opus).
- Rough Pro quota: several 5-hour windows. The order allows pauses after every ticket.
