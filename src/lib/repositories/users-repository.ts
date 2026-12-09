import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { user } from "@/lib/db/schema";
import type { MemberRole } from "@/lib/auth/roles";

export type UserRow = typeof user.$inferSelect;

export async function findUserById(db: Database, userId: string): Promise<UserRow | null> {
  const [row] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  return row ?? null;
}

/** Every account except deleted ones, newest first, for the admin's user list. */
export async function listUsers(db: Database): Promise<UserRow[]> {
  return db.select().from(user).where(isNull(user.deletedAt)).orderBy(desc(user.createdAt));
}

/** Changes the account state an admin may change (roles: see changeUser); false when the account does not exist. */
export async function updateUserAdminFields(
  db: Database,
  userId: string,
  change: Partial<{ disabledAt: Date | null; emailVerified: boolean }>,
): Promise<boolean> {
  const updated = await db.update(user).set({ ...change, updatedAt: new Date() }).where(eq(user.id, userId)).returning({ id: user.id });
  return updated.length === 1;
}

/** Active (not deactivated, not deleted) accounts with one of `roles`, except `exceptUserId`: who hears about something. */
export async function listActiveWithRoles(
  db: Database,
  roles: readonly MemberRole[],
  exceptUserId?: string,
): Promise<Array<{ email: string; name: string }>> {
  return db
    .select({ email: user.email, name: user.name })
    .from(user)
    .where(and(inArray(user.role, [...roles]), isNull(user.disabledAt), isNull(user.deletedAt), exceptUserId ? ne(user.id, exceptUserId) : undefined));
}

/**
 * The authors of public patches, by id: name, picture and deletion. Accounts that hide their name on public patches
 * (privacy setting) are left out, so nothing about them is shown.
 */
export async function findPublicAuthors(db: Database, userIds: readonly string[]): Promise<Map<string, { name: string; image: string | null; deleted: boolean }>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name, image: user.image, deletedAt: user.deletedAt, shown: user.showNameOnPublicPatches })
    .from(user)
    .where(inArray(user.id, [...new Set(userIds)]));
  return new Map(
    rows
      .filter((row) => row.shown || row.deletedAt)
      .map((row) => [row.id, { name: row.name, image: row.deletedAt ? null : row.image, deleted: row.deletedAt !== null }]),
  );
}

/** The account's privacy settings, as changed in the settings. */
export async function updatePrivacySettings(db: Database, userId: string, change: { showNameOnPublicPatches: boolean }): Promise<void> {
  await db.update(user).set({ ...change, updatedAt: new Date() }).where(eq(user.id, userId));
}

/**
 * Whether another account (not `exceptUserId`, not deleted) already uses the display name. Names are compared
 * without case and outer spaces, so "Ada" and " ada " count as the same.
 */
export async function isDisplayNameTaken(db: Database, name: string, exceptUserId?: string): Promise<boolean> {
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        sql`lower(trim(${user.name})) = ${name.trim().toLowerCase()}`,
        isNull(user.deletedAt),
        exceptUserId ? ne(user.id, exceptUserId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
}
