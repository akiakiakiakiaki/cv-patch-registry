import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity/activity-log";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isAccountPassword, issuePasswordGrant } from "@/lib/auth/password-grant";
import { notifyPasswordLocked } from "@/lib/mail/owner-notifications";
import { clearPasswordFailures, MAX_PASSWORD_FAILURES, recordPasswordFailure, passwordLockedUntil } from "@/lib/auth/password-attempts";
import { serverDatabase } from "@/lib/db/server";
import { isAdmin } from "@/lib/domain/policy";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { getMailer } from "@/lib/mail/mailer";

export const runtime = "nodejs";

const unlockSchema = z.object({ password: z.string().min(1).max(1024) });

const tooManyAttempts = (retryAt: Date) =>
  NextResponse.json({ error: "too-many-attempts", retryAt: retryAt.toISOString() }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000))) } });

/**
 * The password again before a protected action (backups, roles, deleting an account for good): answers a short-lived
 * grant (see password-grant). Only admins and the owner have such actions. After MAX_PASSWORD_FAILURES wrong
 * passwords the account is locked out for a while, unchecked, and every owner gets a mail.
 */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = await readJsonLimited(request, 4 * 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = unlockSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });

  const db = await serverDatabase();
  const lockedUntil = await passwordLockedUntil(db, user.id);
  if (lockedUntil) return tooManyAttempts(lockedUntil);

  if (!(await isAccountPassword(db, user.id, body.data.password))) {
    const { failures, windowEndsAt } = await recordPasswordFailure(db, user.id);
    if (failures < MAX_PASSWORD_FAILURES) return NextResponse.json({ error: "wrong-password" }, { status: 403 });
    // Exactly at the limit: the owners hear about it once, not on every refused try after it.
    if (failures === MAX_PASSWORD_FAILURES) {
      await notifyPasswordLocked({ db, mailer: getMailer() }, user, new Date(), windowEndsAt);
      await recordActivity(db, { action: "auth.password-locked", actorId: user.id });
    }
    return tooManyAttempts(windowEndsAt);
  }
  await clearPasswordFailures(db, user.id);
  return NextResponse.json(issuePasswordGrant(user.id), { headers: { "Cache-Control": "no-store" } });
}
