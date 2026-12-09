# Manual check: mi-common-libs integration

Run this check once locally and once on the Vercel preview before the merge to `main` (spec F-14, section 11). Estimated time: 30 to 45 minutes. Every step has an expected result and a checkbox.

## Rules (spec section 4)

- Local development and the Vercel preview share one development database and development storage on Supabase. Whatever one creates, the other sees. Production is separate and is not part of this check.
- Verification is on (`AUTH_REQUIRE_EMAIL_VERIFICATION=true`) locally and on the preview, with real mails via Brevo. The mode "verification off" is covered only by the automated tests.
- Your manually registered test users in the development database ("Test user 1/2/3" below, your own addresses) may be used and changed in this check: sign-in, profile, avatar, patch, role change, deactivate, sign-in lock, password reset. Nothing else about them.
- Only the steps that need a real sign-up create new accounts: A1 (local) and B2 (preview). They are marked by the display-name prefix `mi-int-test-`. Their addresses are your own and must not be registered in the development database yet. B4 ("already registered") uses an existing test user.
- Real user accounts (non-test users) and your owner account are never changed or deleted.
- At the end, delete only the accounts created in this check, with the app's admin function ("Deactivate", then "Delete for good"). Never delete with SQL. Activity log entries may remain. Existing test users are reset, not deleted: role as before, active again. A password changed in B10 may stay.
- No backup restore. Do not trigger the setup (`/setup`): it is already completed in the development database.
- The first-run setup is checked only by the automated tests, or locally against an empty PGlite database (see step 4.1).

## Before you start

- [ ] **P1** Local env files are switched to the new setup, with `AUTH_REQUIRE_EMAIL_VERIFICATION=true` (do not read env files for this; the developer checks it).
- [ ] **P2** Vercel: the variables and the Install Command are set (Preview has `AUTH_REQUIRE_EMAIL_VERIFICATION=true`), and the branch is pushed. The preview build is green: the step `vercel-fetch-submodule` ends without error and the pnpm version matches `packageManager` (otherwise set `ENABLE_EXPERIMENTAL_COREPACK=1`).
- [ ] **P3** Mail: Brevo is used locally and on the preview, so all verification, "already registered" and reset mails arrive in your mailbox. If your local `MAIL_PROVIDER` is `console`, the links are printed by the local dev server instead; use them there.
- [ ] **P4** Prepare test files: a PNG or JPEG for the avatar (not larger than the app's limit), an MP3 or M4A sample of at most 30 seconds and 1.5 MB, and a small SVG panel without scripts. Keep them outside the repository.
- [ ] **P5** Keep your own admin (owner) account signed in, in one browser window, for the whole check. Only the owner changes roles (spec section 4; the role change also needs your password).
- [ ] **P6** Use a second browser profile or a private window for the accounts you test as a user, so that your owner session stays separate.
- [ ] **P7** Write down the current role and "Active" state of Test user 2 and Test user 3 (`/admin/users`) for the reset in C2, and the passwords of Test users 1 to 3 for the sign-ins.

## Accounts

| Name | Address | Kind | Used in | Cleanup |
|---|---|---|---|---|
| `mi-int-test-user` (new account N1) | your new address 1 | created in A1 (local) | A1 to A9: sign-up, confirmation link, sign-in, name, avatar, patch, sample, SVG panel, export/import, sign-out | deactivate, delete for good |
| `mi-int-test-preview` (new account N2) | your new address 2 | created in B2 (preview) | B2, B3, B7: sign-up, confirmation, deactivated notice | deactivate, delete for good |
| Test user 1 (existing) | its own address | existing | B4 "already registered" mail | none, unchanged |
| Test user 2 (existing) | its own address | existing | B6 role change to Admin and back | role as before (C2) |
| Test user 3 (existing) | its own address | existing | B9 sign-in lock, B10 password reset, B11 sign-in | active again if needed; the new password may stay |

You set your own test users for "Test user 1/2/3" (they can be three different users, or fewer if one can serve several steps: they never need to be used at the same time).

Do not register any other address. Do not use the names of existing accounts for anything but the read-only name check in step A4.

## Part A: local development (verification on)

Start the app locally against the development database (`DB_DRIVER` and the other variables as in `.env.example`, verification on, Brevo mail). Open the app in a normal browser window.

- [ ] **A1 Sign-up with verification on (new address 1).** Route `/register`. Enter the name `mi-int-test-user`, address 1 and a password of at least 8 characters. Expected: the screen "We have sent an email to …" (`auth.checkMailTo`), no sign-in. Open the confirmation mail, press "Confirm email address" and continue with the next step.
- [ ] **A2 Sign-in.** Sign out (user menu, "Sign out"). Route `/login`. Sign in with account N1 (`mi-int-test-user`). Expected: you are back on the app, signed in as `mi-int-test-user`.
- [ ] **A3 Profile name change.** Route `/settings`, section "Profile", field "Display name". Change it to `mi-int-test-user-2` and press "Save name". Expected: "Your name has been saved." The header shows the new name.
- [ ] **A4 Taken name.** Still on `/settings`. Type the display name of an existing account (read it in the admin user list, do not save it). Expected: "This name is already taken. Please choose another one." and no save. Then type `mi-int-test-user-2` again or an unused `mi-int-test-` name.
- [ ] **A5 Avatar upload.** `/settings`, "Upload picture" with the PNG or JPEG from P4. Choose the part to show, press "Save picture". Expected: "Your picture has been saved." The picture appears next to your name.
- [ ] **A6 Patch with sample upload and playback.** Route `/` (patch sheet). Press "New patch", then in the "Audio sample" section choose the MP3 or M4A file, enter a sample title and a license, confirm the rights and press "Upload sample". Expected: "Sample uploaded." The audio player in the section plays the sample. Keep the patch private (do not switch on "Patch public").
- [ ] **A7 SVG panel upload.** Route `/`. In the synthesizer selector of the patch sheet choose "+ New synthesizer", then "Upload panel" with the SVG from P4. Expected: "Checking panel …" then "Panel accepted." Then press "Cancel". Do not press "Create synth": a synth created in the check stays visible as "Deleted user" after its account is deleted.
- [ ] **A8 Patch export and import.** Route `/`, patch list: "Download all patches" saves a JSON file. Then "Import patches" with that file. Expected: the status "Import complete · … added, … applied" or the import conflict dialog (choose "Keep local version"). No duplicate patch appears in the list.
- [ ] **A9 Sign-out.** User menu, "Sign out". Expected: you are a guest again; the guest view is shown.

## Part B: Vercel preview (verification on)

Open the preview URL of the branch. The preview uses the same development database, so the existing test users are visible here. Account N1 from part A may already be deleted or still exist, depending on when you clean up.

- [ ] **B1 Existing account session kept after deployment.** Open the preview URL in the browser where your existing (non-test) account was signed in before the deployment. Expected: you are still signed in, without signing in again. Change nothing in that account. If you are signed out, check that `BETTER_AUTH_SECRET` did not change (a changed secret signs everyone out, spec section 11); do not change the account to fix it.
- [ ] **B2 Sign-up with verification on.** Route `/register`. Create `mi-int-test-preview` (account N2) with new address 2. Expected: the screen "We have sent an email to …" (`auth.checkMailTo`), no sign-in. Open the confirmation mail and press "Confirm email address". Expected: the confirmation page opens.
- [ ] **B3 Sign-in before and after confirmation.** Route `/login` with account N2. Expected before confirmation: "Please verify your email address first." Expected after confirmation: signed in. Keep this window signed in as account N2 for step B7.
- [ ] **B4 "Already registered" mail.** Sign out (in a separate window if needed). Route `/register` with the name of Test user 1 and its (already registered) address. Expected: the same answer as for a new address ("We have sent an email to …"). Test user 1's address receives the mail "You already have an account" with the link "Forgot password". Expected: no second account exists (the admin user list shows Test user 1 once) and Test user 1 is unchanged.
- [ ] **B5 Test user 3 can sign in.** Route `/login` with Test user 3 and its current password. Expected: signed in. Then sign out. (No new sign-up in this step.)
- [ ] **B6 Admin role change on a test account.** Owner window, route `/admin/users`, row of Test user 2: change the role select of that row to Admin and enter your password when asked. Expected: the role shows Admin. Sign in as Test user 2 on the preview and open `/admin`. Expected: the admin area opens. Back in the owner window, change the role back to the role you noted in P7, with your password. Expected: the role is as before. `/admin/activity` lists "Role changed" for Test user 2.
- [ ] **B7 Deactivated account notice.** Owner window, `/admin/users`, row `mi-int-test-preview` (N2): switch "Active" off. Expected: the switch shows deactivated. In account N2's window (still signed in from B3), the notice "Account deactivated" appears (`auth.disabledTitle`) and B is signed out at once. Then `/login` with account N2. Expected: "This account has been deactivated. Please contact an admin." Account N2 stays deactivated for the cleanup.
- [ ] **B8 Vercel preview sign-in.** Route `/login` with the existing (non-test) owner account on the preview. Expected: sign-in works and you reach the app. Do not change its password or any data. (Skip if B1 already signed you in and you did not sign out.)
- [ ] **B9 Wrong password until lockout (last sign-in step).** Route `/login` with Test user 3, wrong password, 5 times in a row. Expected: attempts 1 to 4 show "Email or password is incorrect." The next attempt shows "Too many sign-in attempts. Sign-in is locked for up to 15 minutes. Setting a new password unlocks your account right away." with the link "Forgot password?". Do not send more than about 10 sign-in requests in a minute.
- [ ] **B10 Password reset.** Press "Forgot password?" (route `/forgot-password`), enter Test user 3's address and press "Send link". Expected: "If an account exists for this address, we sent a reset link." Open the mail, press the link (route `/reset-password`), enter a new password twice and press "Save password". Expected: "Your password has been changed. You can sign in now." The reset lifts only the account lock.
- [ ] **B11 Sign-in with the new password.** Route `/login` with Test user 3 and the new password. Expected: signed in. If the lock message still shows, the lock is the per-address lock (it applies to your network for up to 15 minutes): wait 15 minutes, or use another network, and try again. Waiting is the only way out for this lock.

## Cleanup

Do this only after step B11 succeeded, or after waiting 15 minutes if the sign-in lock is still on (the owner session from P5 is not affected by the sign-in lock).

- [ ] **C1 Make the test patches private.** Check that no patch of account N1 is public (route `/explore` shows public patches). If one is, make it private or delete it in the patch list. Public patches stay after an account is deleted.
- [ ] **C2 Reset the existing test users.** `/admin/users`: Test user 2 has the role from P7. Test user 3 is active again if it was deactivated, and has the "Active" state from P7. Expected: both as before. A new password of Test user 3 may stay.
- [ ] **C3 Deactivate the new accounts.** `/admin/users`: switch "Active" off for `mi-int-test-user` (N1). `mi-int-test-preview` (N2) is already deactivated (B7). Expected: each switch shows deactivated.
- [ ] **C4 Delete the new accounts for good.** In `/admin/users`, press "Delete for good" (`admin.users.deleteAria`) for `mi-int-test-user` and `mi-int-test-preview`, confirm the dialog. Expected: "The account of … has been deleted. Its data was emailed to …" for each. If "The email with the data could not be sent …" appears, nothing was deleted: retry later. Never delete the existing test users.
- [ ] **C5 Check the result.** `/admin/users` lists no `mi-int-test-` account. Existing accounts are unchanged except the agreed test-user changes (role reset, new password). Samples of the deleted patches are gone from `/admin/samples`. Do not restore a backup and do not run any setup step.

## Step 4: first-run setup (automated only)

- [ ] **4.1** The first-run setup is covered by the automated tests (`pnpm test:run`, `pnpm test:e2e`). Optional, locally only: start with an empty PGlite database by setting `DB_DRIVER=pglite` and a fresh, empty `DB_PGLITE_DIR` that does not exist yet (outside the repository and not the existing data directory). Expected: the setup runs only in this empty database and the app starts after it. Never run the setup against the shared development database.

## Time budget

Part A about 15 minutes (plus the confirmation mail), part B about 20 minutes, cleanup about 5 minutes. The 15-minute wait in B11 or C is the only fixed delay.
