import { and, eq, gt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { verification } from "@/lib/db/schema";

/** Wrong passwords for protected actions allowed per account within LOCK_WINDOW_MS; the next one is refused unchecked. */
export const MAX_PASSWORD_FAILURES = 5;
/** Counted from the first wrong password; after it the count starts over. */
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

/**
 * Wrong passwords for protected actions per account, kept in Better Auth's `verification` table (short-lived values with an
 * expiry), so they count across every server instance without an own table. One row per account, id = identifier.
 */
function rowId(userId: string): string {
  return `password-confirm-failures:${userId}`;
}

/** When the account may try again, or null when it may try now. */
export async function passwordLockedUntil(db: Database, userId: string, now = new Date()): Promise<Date | null> {
  const [row] = await db
    .select({ value: verification.value, expiresAt: verification.expiresAt })
    .from(verification)
    .where(and(eq(verification.id, rowId(userId)), gt(verification.expiresAt, now)))
    .limit(1);
  return row && Number(row.value) >= MAX_PASSWORD_FAILURES ? row.expiresAt : null;
}

/**
 * Counts one wrong password, in one statement, so parallel attempts cannot slip past the limit. Answers the count
 * within the current window and when that window ends.
 */
export async function recordPasswordFailure(db: Database, userId: string, now = new Date()): Promise<{ failures: number; windowEndsAt: Date }> {
  const id = rowId(userId);
  const windowEnd = new Date(now.getTime() + LOCK_WINDOW_MS);
  const expired = sql`${verification.expiresAt} <= ${now}`;
  const [row] = await db
    .insert(verification)
    .values({ id, identifier: id, value: "1", expiresAt: windowEnd, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: verification.id,
      set: {
        value: sql`case when ${expired} then '1' else (cast(${verification.value} as integer) + 1)::text end`,
        expiresAt: sql`case when ${expired} then ${windowEnd} else ${verification.expiresAt} end`,
        updatedAt: now,
      },
    })
    .returning({ value: verification.value, expiresAt: verification.expiresAt });
  return { failures: Number(row!.value), windowEndsAt: row!.expiresAt };
}

/** A right password starts the count over. */
export async function clearPasswordFailures(db: Database, userId: string): Promise<void> {
  await db.delete(verification).where(eq(verification.id, rowId(userId)));
}
