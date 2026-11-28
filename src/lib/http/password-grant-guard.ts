import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { PASSWORD_GRANT_HEADER, isValidPasswordGrant } from "@/lib/auth/password-grant";
import { canManageBackups } from "@/lib/domain/policy";

type Actor = NonNullable<Awaited<ReturnType<typeof requireUser>>>;

const passwordRequired = () => NextResponse.json({ error: "password-required" }, { status: 403 });

/** Whether the request carries a grant from a recent password check of this account (see password-grant). */
export function hasPasswordGrant(request: Request, userId: string): boolean {
  return isValidPasswordGrant(request.headers.get(PASSWORD_GRANT_HEADER), userId);
}

/** For a protected action: the signed-in account with a recent password check; 401 without a session, else 403. */
export async function authorizeWithPassword(request: Request): Promise<{ ok: true; user: Actor } | { ok: false; response: NextResponse }> {
  const user = await requireUser();
  if (!user) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  if (!hasPasswordGrant(request, user.id)) return { ok: false, response: passwordRequired() };
  return { ok: true, user };
}

/** Every backup route: the owner, with a recent password check. Answers 401 without a session, 403 for anyone else. */
export async function authorizeBackupRequest(request: Request): Promise<{ ok: true; user: Actor } | { ok: false; response: NextResponse }> {
  const user = await requireUser();
  if (!user) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  if (!canManageBackups(user)) return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  if (!hasPasswordGrant(request, user.id)) return { ok: false, response: passwordRequired() };
  return { ok: true, user };
}
