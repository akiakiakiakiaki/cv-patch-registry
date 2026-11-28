import { strToU8, zipSync } from "fflate";
import type { Database } from "@/lib/db/client";
import type { MailAttachment } from "@/lib/mail/mail-types";
import { collectUserData } from "@/lib/repositories/user-data-repository";

/**
 * Everything stored about an account as one JSON file in a ZIP (see collectUserData), or null for an unknown
 * account. Sent before an account is deleted, and downloadable from the settings at any time. Zipped: mail services
 * refuse .json attachments (Brevo does), and it keeps the file small.
 */
export async function buildUserDataArchive(db: Database, userId: string, exportedAt = new Date()): Promise<MailAttachment | null> {
  const data = await collectUserData(db, userId);
  if (!data) return null;
  const json = JSON.stringify({ format: "cv-patch-registry-user-data", version: 1, exportedAt, ...data }, null, 2);
  const baseName = `cv-patch-registry-${exportedAt.toISOString().slice(0, 10)}`;
  return { name: `${baseName}.zip`, content: zipSync({ [`${baseName}.json`]: strToU8(json) }) };
}
