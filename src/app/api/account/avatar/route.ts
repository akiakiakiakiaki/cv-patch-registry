import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity/activity-log";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { readBodyLimited } from "@/lib/http/read-limited";
import { getStorage } from "@/lib/storage";
import { AVATAR_MAX_BYTES, removeAvatar, storeAvatar } from "@/lib/users/avatar";

export const runtime = "nodejs";

/** The signed-in account's own picture: the cropped square as the raw request body (PNG or JPEG). */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const bytes = await readBodyLimited(request, AVATAR_MAX_BYTES);
  if (!bytes) return NextResponse.json({ error: "too-large" }, { status: 413 });
  const db = await serverDatabase();
  const result = await storeAvatar({ db, storage: getStorage() }, user.id, bytes);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: result.reason === "quota" ? 409 : 422 });
  await recordActivity(db, { action: "account.picture", actorId: user.id, details: { picture: "set" } });
  return NextResponse.json({ image: result.image }, { status: 201 });
}

/** Removes the picture; the default icon is shown again. */
export async function DELETE(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = await serverDatabase();
  await removeAvatar({ db, storage: getStorage() }, user.id);
  await recordActivity(db, { action: "account.picture", actorId: user.id, details: { picture: "removed" } });
  return new NextResponse(null, { status: 204 });
}
