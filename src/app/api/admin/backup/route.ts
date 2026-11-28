import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity/activity-log";
import { exportBackupData } from "@/lib/backup/backup-service";
import { notifyBackupExported } from "@/lib/mail/owner-notifications";
import { serverDatabase } from "@/lib/db/server";
import { authorizeBackupRequest } from "@/lib/http/password-grant-guard";
import { getMailer } from "@/lib/mail/mailer";
import { storagePublicUrl } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The owner, after the password check: the database part of a backup, plus where the browser fetches each file. */
export async function GET(request: Request) {
  const access = await authorizeBackupRequest(request);
  if (!access.ok) return access.response;
  const db = await serverDatabase();
  const data = await exportBackupData(db);
  const fileUrls = Object.fromEntries(data.manifest.files.map((key) => [key, storagePublicUrl(key)]));
  await notifyBackupExported({ db, mailer: getMailer() }, access.user, new Date());
  await recordActivity(db, { action: "backup.export", actorId: access.user.id, details: { files: data.manifest.files.length } });
  return NextResponse.json({ ...data, fileUrls }, { headers: { "Cache-Control": "no-store" } });
}
