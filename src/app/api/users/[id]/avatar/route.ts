import { NextResponse } from "next/server";
import { serverDatabase } from "@/lib/db/server";
import { storagePublicUrl } from "@/lib/storage";
import { currentAvatarKey } from "@/lib/users/avatar";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Public: an account's picture, as a redirect to the stored file (see avatarPath). Pictures are shown next to public
 * patches, so they are not secret. The `v` parameter changes with each new picture, so the answer may be cached.
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const key = await currentAvatarKey(await serverDatabase(), id);
  if (!key) return NextResponse.json({ error: "not-found" }, { status: 404 });
  // Local storage answers a path of this app, Supabase a full URL; both resolve against the request.
  const response = NextResponse.redirect(new URL(storagePublicUrl(key), request.url), 302);
  response.headers.set("Cache-Control", "public, max-age=86400");
  return response;
}
