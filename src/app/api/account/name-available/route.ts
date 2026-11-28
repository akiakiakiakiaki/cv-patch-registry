import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { isDisplayNameTaken } from "@/lib/repositories/users-repository";
import { displayNameProblem } from "@/lib/users/profile-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Whether a display name is free, while someone types it: when registering (no session) or in the settings (the
 * own current name counts as free). Names are public next to shared patches, so this reveals nothing secret.
 * Saving checks again (see checkDisplayName in the auth setup).
 */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name") ?? "";
  if (displayNameProblem(name)) return NextResponse.json({ available: false, reason: "invalid" });
  const user = await requireUser();
  const taken = await isDisplayNameTaken(await serverDatabase(), name, user?.id);
  return NextResponse.json({ available: !taken }, { headers: { "Cache-Control": "no-store" } });
}
