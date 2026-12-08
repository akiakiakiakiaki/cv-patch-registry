import { and, eq, gt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { verification } from "@/lib/db/schema";

/** Wrong passwords for protected actions allowed per account within LOCK_WINDOW_MS; the next one is refused unchecked. */
export const MAX_PASSWORD_FAILURES = 5;
/** Counted from the first wrong password; after it the count starts over. */
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

/**
 * Wrong secrets (passwords for protected actions, the setup token) are counted per key in Better Auth's `verification`
 * table (short-lived values with an expiry), so they count across every server instance without an own table. One
 * row per key, id = identifier.
 */
function passwordKey(userId: string): string {
  return `password-confirm-failures:${userId}`;
}

/** When the key may try again, or null when it may try now. */
export async function attemptsLockedUntil(db: Database, key: string, now = new Date()): Promise<Date | null> {
  const [row] = await db
    .select({ value: verification.value, expiresAt: verification.expiresAt })
    .from(verification)
    .where(and(eq(verification.id, key), gt(verification.expiresAt, now)))
    .limit(1);
  return row && Number(row.value) >= MAX_PASSWORD_FAILURES ? row.expiresAt : null;
}

/** When the account may try again, or null when it may try now. */
export async function passwordLockedUntil(db: Database, userId: string, now = new Date()): Promise<Date | null> {
  return attemptsLockedUntil(db, passwordKey(userId), now);
}

/** Counts one wrong password for protected actions (see recordAttemptFailure). */
export async function recordPasswordFailure(db: Database, userId: string, now = new Date()): Promise<{ failures: number; windowEndsAt: Date }> {
  return recordAttemptFailure(db, passwordKey(userId), now);
}

/**
 * Counts one wrong secret, in one statement, so parallel attempts cannot slip past the limit. Answers the count
 * within the current window and when that window ends.
 */
export async function recordAttemptFailure(db: Database, key: string, now = new Date()): Promise<{ failures: number; windowEndsAt: Date }> {
  const id = key;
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
  await clearAttemptFailures(db, passwordKey(userId));
}

/** A right secret starts the count over (see recordAttemptFailure). */
export async function clearAttemptFailures(db: Database, key: string): Promise<void> {
  await db.delete(verification).where(eq(verification.id, key));
}
