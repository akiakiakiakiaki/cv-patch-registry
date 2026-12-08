import { and, eq, lte } from "drizzle-orm";
import { recordActivity } from "@/lib/activity/activity-log";
import { attemptsLockedUntil, clearAttemptFailures, MAX_PASSWORD_FAILURES, recordAttemptFailure } from "@/lib/auth/password-attempts";
import type { Database } from "@/lib/db/client";
import { user, verification } from "@/lib/db/schema";
import { matchesSetupToken, setupTokenState } from "@/lib/setup/setup-token";
import { displayNameProblem } from "@/lib/users/profile-rules";

/**
 * The first-run setup: while the instance has no account at all, whoever knows SETUP_TOKEN creates the owner. Once
 * any account exists it is closed for good, also if every owner were gone later (then only `npm run db:set-role`
 * helps). Until then nobody can register (see the sign-up hook), so the first account is always the owner.
 */

/** "closed": an account exists. Otherwise open, but usable only with a token of SETUP_TOKEN_MIN_LENGTH. */
export type SetupStatus = "closed" | "missing-token" | "short-token" | "open";

/** One account is enough; deleted ones count as well. */
export async function hasAnyAccount(db: Database): Promise<boolean> {
  const [row] = await db.select({ id: user.id }).from(user).limit(1);
  return row !== undefined;
}

export async function setupStatus(db: Database, setupToken = process.env.SETUP_TOKEN): Promise<SetupStatus> {
  if (await hasAnyAccount(db)) return "closed";
  const state = setupTokenState(setupToken);
  return state === "ok" ? "open" : state === "missing" ? "missing-token" : "short-token";
}

export type SetupFailure =
  | { ok: false; error: "closed" }
  | { ok: false; error: "wrong-token" }
  | { ok: false; error: "locked"; retryAt: Date }
  | { ok: false; error: "invalid-name" }
  | { ok: false; error: "busy" };

/** Wrong tokens are counted per client address, so a stranger cannot lock the operator out from elsewhere. */
const failureKey = (client: string) => `setup-token-failures:${client}`;

/**
 * Checks a token: refused unchecked while the client is locked out (MAX_PASSWORD_FAILURES wrong tokens within
 * LOCK_WINDOW_MS), and closed once an account exists.
 */
export async function verifySetupToken(
  db: Database,
  input: { token: string; client: string },
  setupToken = process.env.SETUP_TOKEN,
  now = new Date(),
): Promise<{ ok: true } | SetupFailure> {
  if ((await setupStatus(db, setupToken)) !== "open") return { ok: false, error: "closed" };
  const key = failureKey(input.client);
  const lockedUntil = await attemptsLockedUntil(db, key, now);
  if (lockedUntil) return { ok: false, error: "locked", retryAt: lockedUntil };
  if (!matchesSetupToken(input.token, setupToken)) {
    const { failures, windowEndsAt } = await recordAttemptFailure(db, key, now);
    return failures >= MAX_PASSWORD_FAILURES ? { ok: false, error: "locked", retryAt: windowEndsAt } : { ok: false, error: "wrong-token" };
  }
  await clearAttemptFailures(db, key);
  return { ok: true };
}

/** Creates the owner's account (verified address, role owner, password as a credential); answers its id. */
export type CreateOwnerAccount = (input: { name: string; email: string; password: string }) => Promise<{ id: string }>;

/** While one setup runs, a second one waits for nothing: it is refused. Stale after a crash once this has passed. */
const CLAIM_ID = "setup-claim";
const CLAIM_MS = 5 * 60 * 1000;

/**
 * Creates the owner: checks the token again (the browser's first step proved nothing on its own), then claims the
 * setup in the database, so two requests at the same moment cannot both create an owner.
 */
export async function setUpOwner(
  deps: { db: Database; createAccount: CreateOwnerAccount },
  input: { token: string; client: string; name: string; email: string; password: string },
  setupToken = process.env.SETUP_TOKEN,
  now = new Date(),
): Promise<{ ok: true; userId: string } | SetupFailure> {
  const { db } = deps;
  const verified = await verifySetupToken(db, input, setupToken, now);
  if (!verified.ok) return verified;
  if (displayNameProblem(input.name)) return { ok: false, error: "invalid-name" };

  await db.delete(verification).where(and(eq(verification.id, CLAIM_ID), lte(verification.expiresAt, now)));
  const claimed = await db
    .insert(verification)
    .values({ id: CLAIM_ID, identifier: CLAIM_ID, value: "", expiresAt: new Date(now.getTime() + CLAIM_MS), createdAt: now, updatedAt: now })
    .onConflictDoNothing()
    .returning({ id: verification.id });
  if (!claimed.length) return { ok: false, error: "busy" };
  try {
    // Checked again inside the claim: an owner may have been created between the first check and the claim.
    if (await hasAnyAccount(db)) return { ok: false, error: "closed" };
    const created = await deps.createAccount({ name: input.name.trim(), email: input.email.trim().toLowerCase(), password: input.password });
    await recordActivity(db, { action: "auth.setup", actorId: created.id });
    return { ok: true, userId: created.id };
  } finally {
    await db.delete(verification).where(eq(verification.id, CLAIM_ID));
  }
}
