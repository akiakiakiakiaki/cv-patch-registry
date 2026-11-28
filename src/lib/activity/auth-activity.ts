import { and, eq, gt, sql } from "drizzle-orm";
import { recordActivity, recordEditActivity } from "@/lib/activity/activity-log";
import type { Database } from "@/lib/db/client";
import { activityLog, user } from "@/lib/db/schema";
import type { Mailer } from "@/lib/mail/mailer";
import { notifyOwnerNewDevice, notifyOwnerPassword } from "@/lib/mail/owner-notifications";
import { findUserById } from "@/lib/repositories/users-repository";
import { describeUserAgent } from "@/lib/utils/user-agent";

/** Runs `record` and only logs a failure: recording must never stop a sign-in, sign-out or password change. */
async function safely(what: string, record: () => Promise<void>): Promise<void> {
  try {
    await record();
  } catch (error) {
    console.error(`[activity] ${what} not recorded`, error);
  }
}

/** How far back a sign-in from the same browser and system makes a device known (no "new device" mail). */
const KNOWN_DEVICE_DAYS = 180;

/**
 * A new session: recorded with browser and system (never the IP address). For an owner account, a sign-in from a
 * browser and system not seen in the last KNOWN_DEVICE_DAYS tells every owner by mail.
 */
export async function recordSignIn(deps: { db: Database; mailer: () => Mailer }, session: { userId: string; userAgent?: string | null }): Promise<void> {
  await safely("sign-in", async () => {
    const device = describeUserAgent(session.userAgent) ?? { browser: "unknown", os: "unknown" };
    const account = await findUserById(deps.db, session.userId);
    if (account?.role === "owner") {
      const since = new Date(Date.now() - KNOWN_DEVICE_DAYS * 24 * 60 * 60 * 1000);
      const [known] = await deps.db
        .select({ id: activityLog.id })
        .from(activityLog)
        .where(
          and(
            eq(activityLog.action, "auth.sign-in"),
            eq(activityLog.actorId, account.id),
            gt(activityLog.startedAt, since),
            sql`${activityLog.details}->>'browser' = ${device.browser}`,
            sql`${activityLog.details}->>'os' = ${device.os}`,
          ),
        )
        .limit(1);
      if (!known) await notifyOwnerNewDevice(deps.db, deps.mailer(), account, device, new Date());
    }
    await recordActivity(deps.db, { action: "auth.sign-in", actorId: session.userId, details: device });
  });
}

/** Wrong passwords at sign-in, collected per account (or for unknown addresses together), never the address itself. */
export async function recordFailedSignIn(db: Database, email: unknown): Promise<void> {
  await safely("failed sign-in", async () => {
    const [account] =
      typeof email === "string" ? await db.select({ id: user.id }).from(user).where(eq(user.email, email.trim().toLowerCase())).limit(1) : [];
    await recordEditActivity(db, { action: "auth.sign-in-failed", actorId: account?.id ?? null });
  });
}

/** A changed or reset password; owners are told when it is an owner's. */
export async function recordPasswordChange(deps: { db: Database; mailer: () => Mailer }, userId: string, kind: "change" | "reset"): Promise<void> {
  await safely(`password ${kind}`, async () => {
    await recordActivity(deps.db, { action: kind === "change" ? "auth.password-change" : "auth.password-reset", actorId: userId });
    const account = await findUserById(deps.db, userId);
    if (account?.role === "owner") await notifyOwnerPassword(deps.db, deps.mailer(), account, kind, new Date());
  });
}
