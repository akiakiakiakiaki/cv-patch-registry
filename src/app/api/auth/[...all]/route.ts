import { authRouteHandlers } from "@mi/next";
import { getAuth } from "@/lib/auth";
import { ensureDatabase } from "@/lib/db/client";

export const runtime = "nodejs";

let handler: ReturnType<typeof authRouteHandlers> | undefined;
async function authHandler() {
  handler ??= authRouteHandlers(await getAuth());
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
