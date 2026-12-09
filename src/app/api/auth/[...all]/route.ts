import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { ensureDatabase } from "@/lib/db/client";

export const runtime = "nodejs";

let handler: ReturnType<typeof toNextJsHandler> | undefined;
async function authHandler() {
  handler ??= toNextJsHandler(await getAuth());
  return handler;
}

export async function GET(request: Request) {
  await ensureDatabase();
  return (await authHandler()).GET(request);
}

export async function POST(request: Request) {
  await ensureDatabase();
  return (await authHandler()).POST(request);
}
