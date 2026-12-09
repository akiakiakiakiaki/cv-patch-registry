import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { AppLocalStorage } from "@/lib/storage/app-local-storage";
import { uploadServingHeaders } from "@/lib/storage/content-types";
import { isValidUploadKey } from "@/lib/storage/upload-url";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ key: string }> };

/** Serves local uploads. Other providers serve their files themselves. */
export async function GET(_request: Request, { params }: RouteContext) {
  const { key } = await params;
  if (!isValidUploadKey(key)) return new NextResponse(null, { status: 404 });
  const storage = getStorage();
  if (!(storage instanceof AppLocalStorage)) return new NextResponse(null, { status: 404 });

  try {
    const bytes = await storage.read(key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: { ...uploadServingHeaders(key), "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
