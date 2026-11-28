import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { serverDatabase } from "@/lib/db/server";
import { buildUserDataArchive } from "@/lib/users/user-data-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in account downloads everything stored about it (the same ZIP it gets before being deleted). */
export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const archive = await buildUserDataArchive(await serverDatabase(), user.id);
  if (!archive) return NextResponse.json({ error: "not-found" }, { status: 404 });
  return new NextResponse(archive.content as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${archive.name}"`,
      "Cache-Control": "no-store",
    },
  });
}
