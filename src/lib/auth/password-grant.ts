import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import type { Database } from "@/lib/db/client";
import { account } from "@/lib/db/schema";

/**
 * Protected actions (backups, changing roles, deleting an account for good) need the password again, not only a
 * session: a stolen or forgotten-open session alone must not be enough. After the password check
 * (/api/account/confirm-password) the browser gets a short-lived grant, signed by the server, that it sends with each
 * protected request in this header.
 */
export const PASSWORD_GRANT_HEADER = "x-password-grant";

/** Long enough for a safety backup, the file uploads and the restore, or a few admin actions in a row; short enough to be useless when stolen later. */
export const PASSWORD_GRANT_TTL_MS = 15 * 60 * 1000;

function grantSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is required for password grants");
  // Like Better Auth itself, local development works without a configured secret.
  return "local-development-backup-grant-secret";
}

function signature(userId: string, expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(`password-grant:${userId}:${expiresAt}`).digest("base64url");
}

/** A grant for `userId`, valid for PASSWORD_GRANT_TTL_MS. */
export function issuePasswordGrant(userId: string, now = Date.now(), secret = grantSecret()): { grant: string; expiresAt: number } {
  const expiresAt = now + PASSWORD_GRANT_TTL_MS;
  return { grant: `${expiresAt}.${signature(userId, expiresAt, secret)}`, expiresAt };
}

/** Whether `grant` was issued by this server for `userId` and has not expired. */
export function isValidPasswordGrant(grant: string | null, userId: string, now = Date.now(), secret = grantSecret()): boolean {
  const [expires, given] = (grant ?? "").split(".");
  const expiresAt = Number(expires);
  if (!given || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;
  const expected = Buffer.from(signature(userId, expiresAt, secret));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Checks the account's own sign-in password (Better Auth's hash); false without a password sign-in. */
export async function isAccountPassword(db: Database, userId: string, password: string): Promise<boolean> {
  const [row] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1);
  if (!row?.hash) return false;
  return verifyPassword({ hash: row.hash, password });
}
