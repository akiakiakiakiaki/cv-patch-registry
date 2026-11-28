import { NextResponse } from "next/server";
import { authorizeBackupRequest } from "@/lib/http/password-grant-guard";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { readBodyLimited } from "@/lib/http/read-limited";
import { getStorage } from "@/lib/storage";
import { LocalFsStorage } from "@/lib/storage/local-fs-storage";
import { isValidUploadKey } from "@/lib/storage/upload-url";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ key: string }> };

/** The largest file a backup holds (panels up to 5 MB, samples far smaller). */
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * The owner after the password check, local file storage only: stores one of a backup's files under its key. With Supabase the browser
 * uploads straight to Supabase instead (see SupabaseStorage.uploadTarget).
 */
export async function PUT(request: Request, { params }: RouteContext) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const access = await authorizeBackupRequest(request);
  if (!access.ok) return access.response;
  const storage = getStorage();
  if (!(storage instanceof LocalFsStorage)) return NextResponse.json({ error: "not-found" }, { status: 404 });

  const { key } = await params;
  if (!isValidUploadKey(key)) return NextResponse.json({ error: "invalid" }, { status: 422 });
  const bytes = await readBodyLimited(request, MAX_BYTES);
  if (!bytes) return NextResponse.json({ error: "too-large" }, { status: 413 });
  await storage.putAt(key, bytes);
  return new NextResponse(null, { status: 204 });
}
