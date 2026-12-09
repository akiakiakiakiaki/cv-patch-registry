import { clientAddress as addressFromHeader, readHttpConfig } from "@mi/http";
import { rejectCrossOriginMutationNext } from "@mi/next";
import { NextResponse } from "next/server";

/** The library decides whether the Origin may mutate; the answer keeps the app's body. */
export function rejectCrossOriginMutation(request: Request): NextResponse | null {
  return rejectCrossOriginMutationNext(request) ? NextResponse.json({ error: "forbidden" }, { status: 403 }) : null;
}

/** The answer to an upload for which `readBodyLimited` returned null. */
export function tooLargeResponse(): NextResponse {
  return NextResponse.json({ error: "too-large" }, { status: 413 });
}

/**
 * The client's address from the header named in HTTP_CLIENT_IP_HEADER only, for counting attempts per client.
 * "unknown" when there is none, so such requests share one count.
 */
export function clientAddress(request: Request): string {
  const config = readHttpConfig();
  // "none" is the library's opt-out, not a header name; a client could send a header called "none" itself.
  return config.clientIpHeader === "none" ? "unknown" : addressFromHeader(request, config);
}
