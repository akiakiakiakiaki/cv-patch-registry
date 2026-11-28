import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity/activity-log";
import { z } from "zod";
import { BACKUP_TABLES } from "@/lib/backup/backup-format";
import { restoreBackupData } from "@/lib/backup/backup-service";
import { notifyBackupRestored } from "@/lib/mail/owner-notifications";
import { serverDatabase } from "@/lib/db/server";
import { authorizeBackupRequest } from "@/lib/http/password-grant-guard";
import { listActiveOwners } from "@/lib/mail/admin-mail";
import { getMailer } from "@/lib/mail/mailer";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";

export const runtime = "nodejs";

/** Function payloads on Vercel are limited to 4.5 MB; the files themselves never pass through here. */
const MAX_BYTES = 4 * 1024 * 1024;

const rows = z.array(z.record(z.string(), z.unknown()));
const restoreSchema = z.object({
  manifest: z.object({ migrations: z.number().int().min(0), createdAt: z.string() }).passthrough(),
  tables: z.object(Object.fromEntries(BACKUP_TABLES.map((table) => [table, rows])) as Record<(typeof BACKUP_TABLES)[number], typeof rows>),
});

/**
 * The owner, after the password check: replaces the whole database with a backup's data (see restoreBackupData).
 * Its files must be uploaded first. Everyone, the owner included, is signed out afterwards; the owners of before
 * the restore get a mail about it.
 */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const access = await authorizeBackupRequest(request);
  if (!access.ok) return access.response;

  const parsed = await readJsonLimited(request, MAX_BYTES);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = restoreSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });

  const db = await serverDatabase();
  const owners = await listActiveOwners(db);
  const result = await restoreBackupData(db, body.data);
  if (!result.ok) return NextResponse.json(result, { status: 409 });
  await notifyBackupRestored(getMailer(), owners, access.user, new Date(), body.data.manifest.createdAt);
  // The restore rebuilt the activity log too (it is not part of backups): this is its first entry.
  await recordActivity(db, { action: "backup.restore", actorId: access.user.id, details: { backupCreatedAt: body.data.manifest.createdAt } });
  return NextResponse.json({ ok: true });
}
