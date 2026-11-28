import { NextResponse } from "next/server";
import { z } from "zod";
import { PASSWORD_GRANT_HEADER } from "@/lib/auth/password-grant";
import { authorizeBackupRequest } from "@/lib/http/password-grant-guard";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { getStorage } from "@/lib/storage";
import { isValidUploadKey } from "@/lib/storage/upload-url";

export const runtime = "nodejs";

const targetsSchema = z.object({ keys: z.array(z.string().refine(isValidUploadKey)).min(1).max(200) });

/**
 * The owner, after the password check: where the browser uploads each of a backup's files (see
 * StorageProvider.uploadTarget). Targets in this app (local storage) carry the grant along; outside services never
 * see it.
 */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const access = await authorizeBackupRequest(request);
  if (!access.ok) return access.response;

  const parsed = await readJsonLimited(request, 64 * 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = targetsSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });

  const storage = getStorage();
  const grant = request.headers.get(PASSWORD_GRANT_HEADER)!;
  const entries = await Promise.all(
    body.data.keys.map(async (key) => {
      const target = await storage.uploadTarget(key);
      return [key, target.url.startsWith("/") ? { ...target, headers: { ...target.headers, [PASSWORD_GRANT_HEADER]: grant } } : target] as const;
    }),
  );
  return NextResponse.json({ targets: Object.fromEntries(entries) });
}
