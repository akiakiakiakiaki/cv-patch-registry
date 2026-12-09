---
id: CHG-004
title: Set the privacy policy date to the merge date
status: done
---

- **Reason:** answer to the T-021 assumption: `privacy.updated` should show the release date, the policy text changed.
- **Change:** `privacy.updated` in `en.json` ("Last updated: December 9, 2026") and `de.json` ("Stand: 9. Dezember 2026"); assumptions confirmed in `assumptions.md` (T-017 three-accounts entry marked superseded by CHG-001). Text only. The developer adjusts the date if the merge is later.
- **Commit:** see `git log` on `chg/privacy-updated-date` (merged).
