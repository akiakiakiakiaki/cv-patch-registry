import { NextResponse } from "next/server";
import { ACTIVITY_CATEGORIES, type ActivityCategory } from "@/lib/activity/activity-actions";
import { listActivity, maintainActivityLog } from "@/lib/activity/activity-log";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { canViewActivity } from "@/lib/domain/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The owner only: activity entries, newest first; ?category=, ?actor=, and ?before= (ISO time) with ?beforeId= (the
 * last entry shown) to load older ones.
 */
export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!canViewActivity(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const category = params.get("category");
  const before = params.get("before");
  const beforeDate = before ? new Date(before) : undefined;
  if ((category && !ACTIVITY_CATEGORIES.includes(category as ActivityCategory)) || (beforeDate && Number.isNaN(beforeDate.getTime()))) {
    return NextResponse.json({ error: "invalid" }, { status: 422 });
  }
  const db = await serverDatabase();
  await maintainActivityLog(db);
  const items = await listActivity(db, { category: (category as ActivityCategory | null) ?? undefined, actorId: params.get("actor") ?? undefined, before: beforeDate, beforeId: params.get("beforeId") ?? undefined });
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
