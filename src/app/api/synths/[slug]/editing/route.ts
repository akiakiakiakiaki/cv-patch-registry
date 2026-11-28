import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { startSynthEditing } from "@/lib/synths/synth-service";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ slug: string }> };

/** The synth editor was opened: starts the activity entry its saves are collected into. */
export async function POST(request: Request, { params }: RouteContext) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { slug } = await params;
  if (!(await startSynthEditing(await serverDatabase(), user, slug))) return NextResponse.json({ error: "not-found" }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
