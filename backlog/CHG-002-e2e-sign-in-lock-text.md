---
id: CHG-002
title: E2E sign-in limit test expects the new lock text
status: done
---

- **Reason:** the pre-push hook failed: `e2e/activity.spec.ts` expected `auth.tooManyAttempts`, but T-021 shows `auth.signInLocked` after the 6th wrong password.
- **Change:** test renamed to "... are locked", expectation switched to "Sign-in is locked for up to 15 minutes". Test only, no app code. No other E2E text was affected by T-019 to T-021. Full `pnpm test:e2e`: 27 passed, 2 skipped (webkit upload tests, as before).
- **Note:** `auth.tooManyAttempts` is still used (`AuthForm.tsx` for other 429 answers, `SetupWizard.tsx`), so it stays.
- **Commit:** see `git log` on `chg/e2e-sign-in-lock-text` (merged).
