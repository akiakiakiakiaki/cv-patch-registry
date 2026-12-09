---
id: CHG-001
title: Manual check uses verification on and existing test users
status: done
---

- **Reason:** the developer wants the manual check (T-017) to run with email verification on and with the existing test users.
- **Change:** `docs/manual-check-mi-common-libs.md`: verification on locally and on the preview (P1, A1); existing test users 1 to 3 for B4, B6, B9 to B11; new accounts only in A1 and B2; reset instead of delete for existing users; "Before you start" lists env, Vercel variables, Install Command, pushed branch and the green preview build. Docs only, no code.
- **Commit:** see `git log` on `chg/manual-check-test-users` (merged).
