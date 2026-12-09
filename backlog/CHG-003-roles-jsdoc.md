---
id: CHG-003
title: Merge the duplicated JSDoc blocks in roles.ts
status: done
---

- **Reason:** the epic review found two stacked JSDoc blocks above `MEMBER_ROLES`, one orphaned and still naming `npm run`.
- **Change:** `src/lib/auth/roles.ts`: one block, `pnpm db:set-role`. Comment only. The other epic review findings went to `inbox.md`.
- **Commit:** see `git log` on `chg/roles-jsdoc` (merged).
