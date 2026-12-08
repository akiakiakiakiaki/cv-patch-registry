import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { serverDatabase } from "@/lib/db/server";
import { clientAddress } from "@/lib/http/client-address";
import { rejectCrossOriginMutation } from "@/lib/http/mutation-origin";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { readJsonLimited } from "@/lib/http/read-json-limited";
import { createOwnerAccount } from "@/lib/setup/owner-account";
import { setUpOwner } from "@/lib/setup/setup-service";
import { installStarterPack } from "@/lib/setup/starter-pack";
import { getStorage } from "@/lib/storage";
import { MAX_NAME_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/users/profile-rules";
import { setupFailureResponse } from "@/lib/http/setup-responses";

export const runtime = "nodejs";

const ownerSchema = z.object({
  token: z.string().min(1).max(1024),
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  email: z.email().max(254),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  starterPack: z.boolean().optional(),
});

/**
 * Second step of the setup: creates the owner (the token is checked again), adds the starter pack when asked for, and
 * signs them in. Only while the instance has no account; afterwards it answers 404 like the page.
 */
export async function POST(request: Request) {
  const originFailure = rejectCrossOriginMutation(request);
  if (originFailure) return originFailure;
  const parsed = await readJsonLimited(request, 8 * 1024);
  if (!parsed.ok) return invalidJsonResponse(parsed.reason);
  const body = ownerSchema.safeParse(parsed.value);
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 422 });

  const db = await serverDatabase();
  const { starterPack, ...owner } = body.data;
  const result = await setUpOwner({ db, createAccount: createOwnerAccount }, { ...owner, client: clientAddress(request) }, process.env.SETUP_TOKEN);
  if (!result.ok) return setupFailureResponse(result);
  // The owner exists either way; a failed starter pack is reported, not undone.
  let starter: "none" | "installed" | "failed" = "none";
  if (starterPack) {
    const installed = await installStarterPack({ db, storage: getStorage() }, result.userId).catch((error: unknown) => ({ ok: false as const, error: String(error) }));
    if (!installed.ok) console.error("[setup] starter pack not installed", installed.error);
    starter = installed.ok ? "installed" : "failed";
  }
  // Signed in right away; if that fails the account still exists and the sign-in page works.
  const signedIn = await getAuth()
    .api.signInEmail({ body: { email: body.data.email.trim().toLowerCase(), password: body.data.password }, headers: request.headers })
    .then(() => true)
    .catch(() => false);
  return NextResponse.json({ ok: true, signedIn, starterPack: starter }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
