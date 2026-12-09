<!-- PROJECT-OWNED. Blocking questions for the developer. Write the answer on the same line after "Answer:". -->
# Open questions

Format:
```
### Q-001 (T-012, blocked): <question>
Proposal: <default>
Answer:
```

### Q-001 (T-005, blocked): The library counts the 80-character name limit in code points, so the server accepts longer names than today (e.g. 80 emoji = 160 UTF-16 units). Accept this, or keep today's limit?
Proposal: keep today's limit: the app additionally rejects `name.trim().length > MAX_NAME_LENGTH` on sign-up, update-user and name-available, with a test (a few lines; `spec.md` and its approval stay valid). Alternative: accept the looser limit and record it in `spec.md` section 9 (invalidates the spec approval). The work is finished on branch `t/T-005-core-utilities`, not merged.
Answer: Vorschlag. Die App prüft zusätzlich das heutige Limit (wie bisher gezählt), die Spec bleibt unverändert. (2026-12-08)

### Q-002 (T-010, blocked): `pnpm db:generate` (AC2) was denied to the agent by the auto mode permission check. Can you run it on branch `t/T-010-auth-schema` and confirm that it reports no changes?
Proposal: run `pnpm db:generate`, then `git status --porcelain drizzle/` (expected: no schema changes, empty status). `tests/db/auth-schema.test.ts` already finds no difference to the latest migration snapshot through `drizzle-kit/api`.
Answer: pnpm db:generate meldet „No schema changes, nothing to migrate“ (13 Tabellen), git status --porcelain drizzle/ ist leer. Keine Migration nötig. (2026-12-08)

### Q-003 (T-019, blocked): Sign-in attempts refused by the library lockout (429) get no `auth.sign-in-failed` activity entry, so a continuing attack shows only about 5 entries per 15-minute window. Accept this, or record refused attempts too?
Proposal: accept it and add one sentence to `spec.md` section 9 (no code; invalidates the spec approval, re-approve with `scripts/approve.sh`). Alternative: record refused attempts from the app plugin (extra implementation round; feasibility not yet verified, and the log grows during an attack). The work is finished on branch `t/T-019-auth-app-rules`, not merged. That branch also holds ADR-018 (`proposed`: sign-in entries come from the app plugin instead of `onEvent`); please accept or reject it with the answer.
Answer: akzeptiert. Während der Sperre abgewiesene Versuche werden nicht protokolliert (das Log soll bei Angriffen nicht volllaufen; das 5-Versuche-Muster bleibt sichtbar). spec.md bitte NICHT ändern; Abweichung als Konsequenz in ADR-018 festhalten. ADR-018: angenommen. (2026-12-08)

### Q-004 (T-014, blocked): `defineRoles` exists only in the `@mi/auth` root, which would pull server code into the browser bundle. May `roles.ts` keep its own role list (type-pinned and tested against the library) instead of taking it from `defineRoles` as AC3 and `architecture.md` say?
Proposal: yes, accept ADR-019 (`architecture.md` stays unchanged, approval stays valid). Alternative: hold T-014 until a library patch offers a browser-safe export. The work is finished on branch `t/T-014-session-roles-attempts`, not merged.
Answer: Vorschlag, ADR-019 angenommen. Rollen als feste Liste in der App, abgesichert durch einen Test gegen die Library. (2026-12-08)

### Q-005 (E-01 review, not blocking the current tickets; to be answered before the merge to main): The privacy policy no longer matches the integrated auth. `privacy.visit.rateLimit` describes one IP counter deleted after a few minutes, but the library lockout also stores a hash of the entered e-mail (also for unknown addresses) and of the client address for 15 minutes (after a successful sign-in the address row stays, at 0). `privacy.mail.p1` lists the only reasons for mails and lacks the "already registered" mail. Update both texts (DE/EN)?
Proposal: yes, one small ticket: draft the wording from the library behaviour, you approve it before the merge.
Answer: Vorschlag angenommen, ein kleines Ticket für beides (T-021). Zuerst die Textentwürfe DE/EN im Chat zeigen, erst nach meiner Freigabe umsetzen. Datenschutzerklärung um die Anmeldesperre ergänzen (Hashes von E-Mail und Client-Adresse, Zweck Schutz vor Passwort-Durchprobieren, Speicherdauer bis 15 Minuten, Rechtsgrundlage berechtigtes Interesse Art. 6 Abs. 1 lit. f DSGVO) und die Mail „bereits registriert“ aufführen (Empfänger, Anlass, Zweck). Stil und Aufbau wie die bestehenden Abschnitte. (2026-12-08) Texte freigegeben, Wortlaut in T-021. Keine eigene Aufräumfunktion. (2026-12-08)

### Q-006 (E-01 review, not blocking the current tickets): Every sign-in 429 says "Please wait a moment and try again", but the new lockout lasts up to 15 minutes. Show a separate message for `TOO_MANY_ATTEMPTS`?
Proposal: yes, same ticket as Q-005: name the 15 minutes and point to "forgot password" (clears the account lock, not the address lock); keep today's text for the 60-second rate limit.
Answer: Vorschlag angenommen, ein kleines Ticket für beides (T-021). Zuerst die Textentwürfe DE/EN im Chat zeigen, erst nach meiner Freigabe umsetzen. Bei gesperrter Anmeldung die Dauer nennen (bis zu 15 Minuten) und als Ausweg einen Link „Passwort vergessen“ anbieten (ein erfolgreicher Reset hebt die Sperre des Kontos auf). Bestehende Komponenten und Stil verwenden. (2026-12-08) Texte freigegeben, Wortlaut in T-021. Keine eigene Aufräumfunktion. (2026-12-08)

### Q-007 (T-016, blocked): The auto mode permission check refused a repeated repo-wide search for the old variable names ("[Unauthorized Access]"). The same search ran before the commit and found them only in expected places; the commit changed docs only. Is that enough for AC1, or will you run the search yourself?
Proposal: you run it once in the terminal and confirm: `git grep -nE "PATCH_DB_PROVIDER|PATCH_DB_DIR|PATCH_DB_POOL_MAX|SUPABASE_SERVICE_ROLE_KEY" t/T-016-env-changeover -- . ':!spec.md' ':!backlog' ':!docs'`. Expected hits only in `src/lib/storage/supabase-storage.ts` (deleted by T-018) and in negative assertions in `tests/unit/storage-wiring.test.ts` (and possibly in notes such as `assumptions.md`).
Answer: Suche ausgeführt. Treffer nur in src/lib/storage/supabase-storage.ts:13 (löscht T-018), tests/unit/storage-wiring.test.ts:24/51/151 (Negativprüfungen) und assumptions.md:50. Keine Treffer für PATCH_DB_PROVIDER, PATCH_DB_DIR, PATCH_DB_POOL_MAX. (2026-12-08)

### Q-008 (T-021 review, not blocking; before the merge to main): The existing privacy sentence on the rate-limit counter ("It is deleted after a few minutes") is not guaranteed: the row with the unhashed IP address is only removed when a later request triggers the clean-up. Change it, and which "last updated" date should the policy carry (today: 28 November 2026)?
Proposal: replace the sentence with DE "Er wirkt höchstens wenige Minuten und wird danach bei einer späteren automatischen Bereinigung gelöscht." / EN "It is effective for a few minutes at most and is deleted afterwards during a later automatic clean-up." and set the date to the release day.
Answer:
