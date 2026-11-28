import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity/activity-log";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { updatePrivacySettings } from "@/lib/repositories/users-repository";

export const runtime = "nodejs";

const privacySchema = z.object({ showNameOnPublicPatches: z.boolean() }).strict();

/** The signed-in account's privacy settings. */
export async function PATCH(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = await readJsonLimited(request, 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = privacySchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });
  const db = await serverDatabase();
  await updatePrivacySettings(db, user.id, body.data);
  await recordActivity(db, { action: "account.privacy", actorId: user.id, details: { ...body.data } });
  return NextResponse.json(body.data);
}
