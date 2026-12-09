import type { Database } from "@/lib/db/client";
import type { MemberRole } from "@/lib/auth/roles";
import type { MailContent } from "@/lib/mail/mail-templates";
import type { Mailer } from "@/lib/mail/mailer";
import { listActiveWithRoles } from "@/lib/repositories/users-repository";
import { mailEach } from "@mi/mail";

/** How many mails went out and how many failed; each caller decides what a failure means. */
export interface MailOutcome {
  sent: number;
  failed: number;
}

const ADMIN_ROLES: readonly MemberRole[] = ["admin", "owner"];

/** Sends one mail to every active admin and the owner, except the account that caused it. Never rejects. */
export async function mailActiveAdmins(db: Database, mailer: Mailer, content: MailContent, exceptUserId: string): Promise<MailOutcome> {
  const result = await mailEach(mailer, await listActiveWithRoles(db, ADMIN_ROLES, exceptUserId), content);
  return { sent: result.sent, failed: result.failed.length };
}

/** The active owner accounts: who hears about backups, also the one who made it (a stolen session shows up so). */
export function listActiveOwners(db: Database) {
  return listActiveWithRoles(db, ["owner"]);
}
