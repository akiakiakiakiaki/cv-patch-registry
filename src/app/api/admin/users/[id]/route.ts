import { readJsonLimited } from "@mi/http";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { rejectCrossOriginMutation } from "@/lib/http/request-guards";
import { resolveLocale } from "@/i18n/config";
import { getMailer } from "@/lib/mail/mailer";
import { getStorage } from "@/lib/storage";
import { authorizeWithPassword, hasPasswordGrant } from "@/lib/http/password-grant-guard";
import { changeUser, deleteUserForGood } from "@/lib/users/user-admin";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** One change per request. The owner role is never assigned here. */
const changeSchema = z.union([
  z.object({ active: z.boolean() }).strict(),
  z.object({ emailVerified: z.boolean() }).strict(),
  z.object({ role: z.enum(["user", "admin"]) }).strict(),
]);

const CHANGE_FAILURE_STATUS = { forbidden: 403, "not-found": 404, busy: 503 } as const;

/**
 * Admins only: activates or deactivates an account, marks its email verified, or (owner only, after a recent password
 * check) sets its role. 503 "busy" (role only): nothing changed, the request can be repeated.
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = await readJsonLimited(request, 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = changeSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });

  if ("role" in body.data && !hasPasswordGrant(request, user.id)) return NextResponse.json({ error: "password-required" }, { status: 403 });
  const { id } = await params;
  const result = await changeUser(await serverDatabase(), user, id, body.data);
  if (result.ok) return NextResponse.json(result.change);
  return NextResponse.json(
    { error: result.error },
    { status: CHANGE_FAILURE_STATUS[result.error], headers: result.error === "busy" ? { "Retry-After": "1" } : undefined },
  );
}

const DELETE_FAILURE_STATUS = { forbidden: 403, "not-found": 404, "not-deactivated": 409, "mail-failed": 502 } as const;

/**
 * Admins only, after a recent password check: deletes a deactivated account for good, after mailing the user a copy
 * of their data (in the language of the admin's browser). 502 when that mail could not be sent; nothing is deleted.
 */
export async function DELETE(request: Request, { params }: RouteContext) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const access = await authorizeWithPassword(request);
  if (!access.ok) return access.response;
  const user = access.user;
  const { id } = await params;
  const result = await deleteUserForGood(
    { db: await serverDatabase(), storage: getStorage(), mailer: getMailer() },
    user,
    id,
    resolveLocale({ acceptLanguage: request.headers.get("accept-language") }),
  );
  if (result.ok) return new NextResponse(null, { status: 204 });
  return NextResponse.json({ error: result.error }, { status: DELETE_FAILURE_STATUS[result.error] });
}
