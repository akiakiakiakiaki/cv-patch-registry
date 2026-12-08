import { NextResponse } from "next/server";
import { z } from "zod";
import { serverDatabase } from "@/lib/db/server";
import { clientAddress } from "@/lib/http/client-address";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { verifySetupToken } from "@/lib/setup/setup-service";
import { setupFailureResponse } from "@/lib/http/setup-responses";

export const runtime = "nodejs";

const tokenSchema = z.object({ token: z.string().min(1).max(1024) });

/** First step of the setup: is this the instance's SETUP_TOKEN? Wrong tokens lock the client out for a while. */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const parsed = await readJsonLimited(request, 4 * 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = tokenSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });
  const result = await verifySetupToken(await serverDatabase(), { token: body.data.token, client: clientAddress(request) }, process.env.SETUP_TOKEN);
  return result.ok ? NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }) : setupFailureResponse(result);
}
