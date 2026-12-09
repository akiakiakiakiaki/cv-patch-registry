<!-- PROJECT-OWNED. One line per finished ticket (by /build). -->
# Progress

- T-001 baseline (npm, before T-002): typecheck GREEN (exit 0); test:run GREEN (142 files, 897 tests); test:e2e GREEN (23 passed); build GREEN. Lint: no script, skipped (ADR-011). AGENTS.project.md commands table matches package.json, no change needed.
- T-002 pnpm switch (12.26.0): typecheck, 897 unit tests and build green; e2e 23/23 in 3 of 5 runs (flaky WebKit test, see inbox.md); review FIX round fixed README examples.
- T-003 mi-common-libs v0.1.0 submodule and @mi/* packages: typecheck, 900 unit tests, 23 e2e, build and dependency checks green; review OK (peer-copy note added to T-011).
- T-004 Vercel submodule fetch script and developer steps: typecheck and 901 unit tests green; review OK.
- E-00 Baseline done; epic review OK. Open: developer steps in T-004 and first preview build.
- T-006 @mi/http (origin check, body limits, client address): typecheck, 910 unit tests, 23 e2e, build green; review OK.
- T-005 @mi/core utilities and name rules incl. Q-001 limit: typecheck, 924 unit tests, 23 e2e, build green; review escalation resolved by the developer.
- T-007 @mi/mail: typecheck, 927 unit tests, 23 e2e, build green; review OK.
- T-008 @mi/storage: typecheck, 954 unit tests, e2e (25 passed, 2 skipped on WebKit), build green; review OK. Before deploying: Vercel needs STORAGE_PROVIDER and SUPABASE_SECRET_KEY.
- T-009 @mi/db: typecheck, 965 unit tests, 25 e2e, build green; review FIX round (retry after failed migration). Before deploying: DB_DRIVER replaces PATCH_DB_*.
- T-010 auth tables from @mi/auth/schema: blocked on Q-002 (developer runs db:generate); typecheck, 971 unit tests, e2e, build green; not yet reviewed or merged.
- T-010 done: developer confirmed no migration (Q-002); review OK; merged.
- T-011 auth through @mi/auth: typecheck, 983 unit tests (1 skipped until T-019), e2e (24 passed, 4 skipped), build green; review FIX round (tests). Do not deploy before T-019.
- T-019 app auth rules: blocked on Q-003 (lockout logging); typecheck, 995 unit tests, 26 e2e, build green; review fixes done; not merged.
- T-012 auth mail texts incl. "already registered": typecheck, 993 unit tests (1 skipped until T-019 merge), build green; review OK; merged.
- T-019 done: Q-003 accepted (ADR-018); merged; typecheck, 1004 unit tests, 26 e2e (2 WebKit skips), build green.
- T-013 auth forms follow the sign-up answer: typecheck, 1009 unit tests, 27 e2e (2 WebKit skips), build green; review OK; merged.
- T-014 session, roles, attempt counters: blocked on Q-004 (ADR-019); typecheck, 1022 unit tests, 27 e2e, build green; review found no code defect; not merged.
- T-014 done: Q-004 accepted (ADR-019); merged; typecheck, 1022 unit tests, 27 e2e (2 WebKit skips), build green.
- T-020 single next copy (@types/node pin, dedupe removed): typecheck, 1022 unit tests, build green; e2e one WebKit cable test flaked once, green on re-run; review OK; merged.
- T-015 library role change adopted, deactivation stays in the app: typecheck, unit tests, admin e2e green; review FIX round (accepted limit recorded); merged.
- E-01 done; epic review: two text points escalated (Q-005, Q-006), cleanups noted in T-016/T-018.
- T-016 env changeover: blocked on Q-007 (search refused by permission check); docs committed on branch, not merged. T-021 added, waits for text approval.
- T-016 env changeover verified (see ticket), README and .env.example updated: typecheck, 1044 unit tests green; AC1 search confirmed by the developer (Q-007); review FIX round; merged.
- T-021 privacy texts and lockout message: typecheck, 1047 unit tests, auth e2e, build green; review OK; merged. Q-008 open.
- T-017 manual check checklist (docs/manual-check-mi-common-libs.md): docs only, trivial, no review; merged. T-018 waits for the developer's manual check.
- T-018 obsolete modules deleted (33 files, -778 lines): typecheck, 1023 unit tests, e2e, build green, no migration; review OK; merged. AC4 exception: old env names only in negative assertions in tests/unit/storage-wiring.test.ts.
