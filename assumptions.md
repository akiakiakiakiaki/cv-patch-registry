<!-- PROJECT-OWNED. Non-blocking assumptions made by the agents. Please skim them at approvals. -->

# Assumptions

Format: `- [ ] <ticket/phase>: <assumption> (default chosen because …)`. Tick = confirmed by the developer (`[x]`).

- [x] kickoff: pnpm version is the one the library declares in `packageManager` (same tool on both sides).
- [x] kickoff: No lint setup is added in this change (not requested).
- [x] kickoff: `AGENTS.project.md` mentions a "Baseline epic" for the pnpm switch; it is part of this change instead.
- [x] kickoff: Admin user management keeps the app's own policy (`domain/policy`); who may change what does not change, even where library admin actions would allow more (e.g. admin self-demotion).
- [x] kickoff: The app's wrong-password counters for protected actions and the setup token use the library's attempt counter if behaviour is identical.
- [x] kickoff: Local development and Vercel preview already send real mail (Brevo), so verification and reset can be tested in both.
- [x] kickoff: Accounts of the manual check use the developer's own e-mail addresses (no prefix) and are marked by display name only (`mi-int-test-`). Only accounts newly created during the check are deleted, with the app's admin function; existing accounts are never touched.
- [x] kickoff: `DATABASE_URL` stays unchanged. The library may log the warning `DB_TLS_NOT_ENFORCED`; adding `sslmode` can change how `pg` checks certificates, so it is not part of this change without a test on preview.
- [x] kickoff: The fixed settings `HTTP_CLIENT_IP_HEADER=x-real-ip` and the sender name "CV Patch Registry" are public configuration, so the spec names them outside the variable table.
- [ ] T-001: The `prepare` script that sets the git hooks path is added to package.json because AC1 requires it and it was missing; it was not exercised via a fresh `npm install` in this run (default chosen because the hooks-path setting is developer-guarded, so the fresh-clone check is left to the developer).
- [ ] T-002: `tsx` was an undeclared (phantom) dependency and is now a devDependency at the previously installed 4.23.15; the direct `node_modules/.bin/*` calls point at the packages' JS entry files because pnpm's `.bin` entries are shell shims (default chosen because it keeps the commands unchanged otherwise).
- [ ] T-003: The app's `tsconfig.json` excludes `libs` and sets `allowImportingTsExtensions`; only library sources the app imports are typechecked, with the app's TypeScript 5.8.2 (default chosen because the library checks its own packages and its sources import with `.ts` extensions).
- [ ] T-005: "The existing invalid name message" is what each form already shows for a blank name: registration `auth.registerError`, setup `setup.invalid`, settings the error-marked field with a disabled save button (no message text there) (default chosen because there is no dedicated "invalid name" string and no new UI text was asked for).
- [ ] T-005: The app's name limit from Q-001 (80 UTF-16 units after trimming, on top of the library rule) also applies to the owner setup and all three name forms, not only to sign-up, update-user and name-available (default chosen because one shared rule keeps client and server in agreement and the setup schema already had this limit).
- [ ] T-006: `HTTP_CLIENT_IP_HEADER=none` makes the app report the address as `unknown` instead of reading a header called `none` (default chosen because the library documents `none` as "all clients share one bucket" and a client could otherwise forge that header).
- [ ] T-007: The library's `mailEach` sends one recipient after the other, the app's old one sent in parallel; kept the library's version (default chosen because the ticket asks for `@mi/mail`, one failure still does not stop the others, and the lists are a few admins).
- [ ] T-007: The app's obsolete mail modules (`mail-config.ts`, `mail-types.ts`, `providers/*`) stay until T-018; tests that spied on the app's `ConsoleMailProvider` now spy on the library's (default chosen because the app's getMailer no longer uses that class, so the spies would see no mails).
- [ ] T-007: No lint command exists (`AGENTS.project.md` lists none), so lint is not part of the checks here (default chosen because adding a lint script is outside this ticket).
