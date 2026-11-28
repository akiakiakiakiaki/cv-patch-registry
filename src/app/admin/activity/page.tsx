import { notFound } from "next/navigation";
import { ActivityLogView } from "@/components/admin/ActivityLogView";
import { listActivity, maintainActivityLog } from "@/lib/activity/activity-log";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { canViewActivity } from "@/lib/domain/policy";
import { listUsers } from "@/lib/repositories/users-repository";

/** Activity: what accounts did, for the owner only (see canViewActivity). */
export default async function ActivityPage() {
  if (!canViewActivity(await requireUser())) notFound();
  const db = await serverDatabase();
  await maintainActivityLog(db);
  const [items, accounts] = await Promise.all([listActivity(db), listUsers(db)]);
  return <ActivityLogView initialItems={items} accounts={accounts.map((account) => ({ id: account.id, name: account.name }))} />;
}
