import { notFound } from "next/navigation";
import { BackupAdminPanel } from "@/components/admin/BackupAdminPanel";
import { requireUser } from "@/lib/auth/session";
import { canManageBackups } from "@/lib/domain/policy";

/** Import/Export: complete backups of data and files, for the owner only (see canManageBackups). */
export default async function BackupAdminPage() {
  const user = await requireUser();
  if (!user || !canManageBackups(user)) notFound();
  return <BackupAdminPanel email={user.email} />;
}
