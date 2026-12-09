# Manual check: mi-common-libs integration

Run this check once locally and once on the Vercel preview before the merge to `main` (spec F-14, section 11). Estimated time: 30 to 45 minutes. Every step has an expected result and a checkbox.

## Rules (spec section 4)

- Local development and the Vercel preview share one development database and development storage on Supabase. Whatever one creates, the other sees. Production is separate and is not part of this check.
- Test only with accounts newly created for this check. They are marked by their display name only (prefix `mi-int-test-`).
- The e-mail addresses are your own. They need no prefix and must not be registered in the development database yet.
- Create only data owned by the accounts listed below.
- Existing accounts, including your manually created test users, are never changed or deleted. Admin actions in this check target only the newly created accounts.
- At the end, delete only the accounts created in this check, with the app's admin function ("Deactivate", then "Delete for good"). Never delete with SQL. Activity log entries may remain.
- No backup restore. Do not trigger the setup (`/setup`): it is already completed in the development database.
- The first-run setup is checked only by the automated tests, or locally against an empty PGlite database (see step 4.1).

## Before you start

- [ ] **P1** Check the value of `AUTH_REQUIRE_EMAIL_VERIFICATION` in the Vercel Preview environment (Vercel dashboard, value only `true` or `false`; do not read local env files for this). Expected: `true`. If it is `false` or unset, the sign-up steps in part B do not show the verification flow: stop and decide with the developer first (turning it on blocks sign-in for unverified accounts).
- [ ] **P2** Local value: `AUTH_REQUIRE_EMAIL_VERIFICATION` is `false` or unset in your local env file. Expected: the local sign-up creates the account and signs it in at once (part A).
- [ ] **P3** Mail: the check assumes Brevo in local and preview, so the mails arrive in your mailbox. If your local `MAIL_PROVIDER` is `console`, the verification and reset links are printed by the local dev server instead; use them there.
- [ ] **P4** Prepare test files: a PNG or JPEG for the avatar (not larger than the app's limit), an MP3 or M4A sample of at most 30 seconds and 1.5 MB, and a small SVG panel without scripts. Keep them outside the repository.
- [ ] **P5** Keep your own admin (owner) account signed in, in one browser window, for the whole check. Only the owner changes roles (spec section 4; the role change also needs your password).
- [ ] **P6** Use a second browser profile or a private window for the accounts you test as a user, so that your owner session stays separate.

## Accounts to create

| Display name | Address | Created in | Used for | Cleanup |
|---|---|---|---|---|
| `mi-int-test-user` (account A) | your address 1 | part A (local, verification off) | sign-up, sign-in, name, avatar, patch, sample, SVG panel, export/import, sign-out, admin role change | deactivate, delete for good |
| `mi-int-test-preview` (account B) | your address 2 | part B (preview, verification on) | verification mail, "already registered" mail, deactivated account notice | deactivate, delete for good |
| `mi-int-test-lock` (account C) | your address 3 | part B (preview) | wrong password lockout, password reset | deactivate, delete for good |

Admin rights for a step: account A gets the role Admin for step B6 only and goes back to User at once. Your owner account does all admin actions.

Do not register any other address. Do not use the names of existing accounts for anything but the read-only name check in step A4.

## Part A: local development (verification off)

Start the app locally against the development database (`DB_DRIVER` and the other variables as in `.env.example`). Open the app in a normal browser window.

- [ ] **A1 Sign-up with verification off.** Route `/register`. Enter the name `mi-int-test-user`, address 1 and a password of at least 8 characters. Expected: the account is created and you are signed in at once (no "check your mail" screen).
- [ ] **A2 Sign-in.** Sign out (user menu, "Sign out"). Route `/login`. Sign in with account A. Expected: you are back on the app, signed in as `mi-int-test-user`.
- [ ] **A3 Profile name change.** Route `/settings`, section "Profile", field "Display name". Change it to `mi-int-test-user-2` and press "Save name". Expected: "Your name has been saved." The header shows the new name.
- [ ] **A4 Taken name.** Still on `/settings`. Type the display name of an existing account (read it in the admin user list, do not save it). Expected: "This name is already taken. Please choose another one." and no save. Then type `mi-int-test-user-2` again or an unused `mi-int-test-` name.
- [ ] **A5 Avatar upload.** `/settings`, "Upload picture" with the PNG or JPEG from P4. Choose the part to show, press "Save picture". Expected: "Your picture has been saved." The picture appears next to your name.
- [ ] **A6 Patch with sample upload and playback.** Route `/` (patch sheet). Press "New patch", then in the "Audio sample" section choose the MP3 or M4A file, enter a sample title and a license, confirm the rights and press "Upload sample". Expected: "Sample uploaded." The audio player in the section plays the sample. Keep the patch private (do not switch on "Patch public").
- [ ] **A7 SVG panel upload.** Route `/`. In the synthesizer selector of the patch sheet choose "+ New synthesizer", then "Upload panel" with the SVG from P4. Expected: "Checking panel …" then "Panel accepted." Then press "Cancel". Do not press "Create synth": a synth created in the check stays visible as "Deleted user" after its account is deleted.
- [ ] **A8 Patch export and import.** Route `/`, patch list: "Download all patches" saves a JSON file. Then "Import patches" with that file. Expected: the status "Import complete · … added, … applied" or the import conflict dialog (choose "Keep local version"). No duplicate patch appears in the list.
- [ ] **A9 Sign-out.** User menu, "Sign out". Expected: you are a guest again; the guest view is shown.

## Part B: Vercel preview (verification on)

Open the preview URL of the branch. The preview uses the same development database, so account A from part A is visible here.

- [ ] **B1 Existing account session kept after deployment.** Open the preview URL in the browser where your existing (non-test) account was signed in before the deployment. Expected: you are still signed in, without signing in again. Change nothing in that account. If you are signed out, check that `BETTER_AUTH_SECRET` did not change (a changed secret signs everyone out, spec section 11); do not change the account to fix it.
- [ ] **B2 Sign-up with verification on.** Route `/register`. Create `mi-int-test-preview` with address 2. Expected: the screen "We have sent an email to …" (`auth.checkMailTo`), no sign-in. Open the confirmation mail and press "Confirm email address". Expected: the confirmation page opens.
- [ ] **B3 Sign-in before and after confirmation.** Route `/login` with account B. Expected before confirmation: "Please verify your email address first." Expected after confirmation: signed in. Keep this window signed in as account B for step B7.
- [ ] **B4 "Already registered" mail.** Sign out (in a separate window if needed). Route `/register`, again with address 2. Expected: the same answer as for a new address ("We have sent an email to …"). Address 2 receives the mail "You already have an account" with the link "Forgot password". Expected: no second account exists (the admin user list shows one `mi-int-test-preview`).
- [ ] **B5 Sign-up of account C.** Route `/register`: `mi-int-test-lock` with address 3, confirm the mail as in B2. Expected: sign-in works after confirmation. Then sign out.
- [ ] **B6 Admin role change on a test account.** Owner window, route `/admin/users`, row `mi-int-test-user`: change the role select of that row to Admin and enter your password when asked. Expected: the role shows Admin. Sign in as account A on the preview and open `/admin`. Expected: the admin area opens. If the sign-in says "Please verify your email address first.", confirm A's email by hand (switch "Email confirmed" in the same row; only for this test account), then sign in again. Back in the owner window, change the role back to User with your password. Expected: the role shows User. `/admin/activity` lists "Role changed" for account A.
- [ ] **B7 Deactivated account notice.** Owner window, `/admin/users`, row `mi-int-test-preview`: switch "Active" off. Expected: the switch shows deactivated. In account B's window (still signed in from B3), the notice "Account deactivated" appears (`auth.disabledTitle`) and B is signed out at once. Then `/login` with account B. Expected: "This account has been deactivated. Please contact an admin." Account B stays deactivated for the cleanup.
- [ ] **B8 Vercel preview sign-in.** Route `/login` with the existing (non-test) owner account on the preview. Expected: sign-in works and you reach the app. Do not change its password or any data. (Skip if B1 already signed you in and you did not sign out.)
- [ ] **B9 Wrong password until lockout (last sign-in step).** Route `/login` with account C (`mi-int-test-lock`), wrong password, 5 times in a row. Expected: attempts 1 to 4 show "Email or password is incorrect." The next attempt shows "Too many sign-in attempts. Sign-in is locked for up to 15 minutes. Setting a new password unlocks your account right away." with the link "Forgot password?". Do not send more than about 10 sign-in requests in a minute.
- [ ] **B10 Password reset.** Press "Forgot password?" (route `/forgot-password`), enter address 3 and press "Send link". Expected: "If an account exists for this address, we sent a reset link." Open the mail, press the link (route `/reset-password`), enter a new password twice and press "Save password". Expected: "Your password has been changed. You can sign in now." The reset lifts only the account lock.
- [ ] **B11 Sign-in with the new password.** Route `/login` with account C and the new password. Expected: signed in. If the lock message still shows, the lock is the per-address lock (it applies to your network for up to 15 minutes): wait 15 minutes, or use another network, and try again. Waiting is the only way out for this lock.

## Cleanup

Do this only after step B11 succeeded, or after waiting 15 minutes if the sign-in lock is still on (the owner session from P5 is not affected by the sign-in lock).

- [ ] **C1 Make the test patches private.** Check that no patch of accounts A, B or C is public (route `/explore` shows public patches). If one is, make it private or delete it in the patch list. Public patches stay after an account is deleted.
- [ ] **C2 Deactivate the test accounts.** Owner window, `/admin/users`: switch "Active" off for `mi-int-test-user` and `mi-int-test-lock`. Account `mi-int-test-preview` is already deactivated (B7). Expected: each switch shows deactivated.
- [ ] **C3 Delete the test accounts for good.** In `/admin/users`, press "Delete for good" (`admin.users.deleteAria`) for each of the three test accounts, confirm the dialog. Expected: "The account of … has been deleted. Its data was emailed to …" for each. If "The email with the data could not be sent …" appears, nothing was deleted: retry later.
- [ ] **C4 Check the result.** `/admin/users` lists no `mi-int-test-` account. All existing accounts are unchanged and active. Samples of the deleted patches are gone from `/admin/samples`. Do not restore a backup and do not run any setup step.

## Step 4: first-run setup (automated only)

- [ ] **4.1** The first-run setup is covered by the automated tests (`pnpm test:run`, `pnpm test:e2e`). Optional, locally only: start with an empty PGlite database by setting `DB_DRIVER=pglite` and a fresh, empty `DB_PGLITE_DIR` that does not exist yet (outside the repository and not the existing data directory). Expected: the setup runs only in this empty database and the app starts after it. Never run the setup against the shared development database.

## Time budget

Part A about 15 minutes, part B about 20 minutes, cleanup about 5 minutes. The 15-minute wait in B11 or C is the only fixed delay.
