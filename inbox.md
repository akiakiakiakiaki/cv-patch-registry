<!-- PROJECT-OWNED. Collected wishes/findings (/note). Processed in a batch with /feedback. -->
# Inbox

- [ ] 2026-12-08 (from /architect, ADR-017): Upgrade Vitest 4 → 5, then use `@mi/testing` helpers where they replace app test helpers 1:1 (e.g. enumeration and storage/mail/database contracts). Rough cost: 1 ticket, possibly 1–2 extra build rounds (142 test files, config and mock API changes of the major version). Not blocking; after the mi-common-libs integration is merged.
- [ ] 2026-12-08 (from T-002): Flaky browser test `e2e/patch-editing.spec.ts:44` (WebKit, "dragging a cable end away…"): `· 0 cables ·` not found after 5 s in 2 of 5 full runs; passed in the others. Package versions are identical to the npm lockfile. It can block a push (pre-push hook). Rough cost: 1 small ticket. Does not block T-002.
