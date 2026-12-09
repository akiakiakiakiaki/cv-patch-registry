import { DEFAULT_LOCALE } from "@/i18n/config";
import type { Database } from "@/lib/db/client";
import { listActiveOwners } from "@/lib/mail/admin-mail";
import { backupExportedMail, backupRestoredMail, ownerNewDeviceMail, ownerPasswordMail, passwordLockedMail } from "@/lib/mail/mail-templates";
import type { Mailer } from "@/lib/mail/mailer";
import { mailEach } from "@mi/mail";

type Person = { name: string; email: string };

/**
 * Every owner hears about each backup and restore, so a misused account shows up. A failed mail is logged and
 * does not stop the backup: the owner who started it is waiting for it.
 */
async function tellOwners(owners: readonly Person[], mailer: Mailer, content: Parameters<typeof mailEach>[2], what: string): Promise<void> {
  const { failed } = await mailEach(mailer, owners, content);
  if (failed.length > 0) console.error(`[backup] ${what}: ${failed.length} owner mail(s) failed`);
}

export async function notifyBackupExported(deps: { db: Database; mailer: Mailer }, actor: Person, at: Date): Promise<void> {
  await tellOwners(await listActiveOwners(deps.db), deps.mailer, backupExportedMail(DEFAULT_LOCALE, { ...actor, at }), "export");
}

/** `owners` as they were before the restore replaced the accounts. */
export async function notifyBackupRestored(mailer: Mailer, owners: readonly Person[], actor: Person, at: Date, backupCreatedAt: string): Promise<void> {
  await tellOwners(owners, mailer, backupRestoredMail(DEFAULT_LOCALE, { ...actor, at, backupCreatedAt }), "restore");
}

/** Too many wrong passwords for protected actions: the account is locked out of them until `lockedUntil`. */
export async function notifyPasswordLocked(deps: { db: Database; mailer: Mailer }, actor: Person, at: Date, lockedUntil: Date): Promise<void> {
  await tellOwners(await listActiveOwners(deps.db), deps.mailer, passwordLockedMail(DEFAULT_LOCALE, { ...actor, at, lockedUntil }), "password lockout");
}

/** An owner account signed in from a browser and system not seen before. */
export async function notifyOwnerNewDevice(db: Database, mailer: Mailer, owner: Person, device: { browser: string; os: string }, at: Date): Promise<void> {
  await tellOwners(await listActiveOwners(db), mailer, ownerNewDeviceMail(DEFAULT_LOCALE, { ...owner, ...device, at }), "new device");
}

/** An owner account's password was changed in the settings or reset by mail. */
export async function notifyOwnerPassword(db: Database, mailer: Mailer, owner: Person, kind: "change" | "reset", at: Date): Promise<void> {
  await tellOwners(await listActiveOwners(db), mailer, ownerPasswordMail(DEFAULT_LOCALE, { ...owner, kind, at }), `password ${kind}`);
}
