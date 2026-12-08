import { NextResponse } from "next/server";
import type { SetupFailure } from "@/lib/setup/setup-service";

const STATUS: Record<SetupFailure["error"], number> = { closed: 404, "wrong-token": 403, locked: 429, "invalid-name": 422, busy: 409 };

/** A refused setup step as an answer; a lockout says when to try again. */
export function setupFailureResponse(failure: SetupFailure): NextResponse {
  if (failure.error === "locked") {
    const seconds = Math.max(1, Math.ceil((failure.retryAt.getTime() - Date.now()) / 1000));
    return NextResponse.json({ error: "locked", retryAt: failure.retryAt.toISOString() }, { status: 429, headers: { "Retry-After": String(seconds) } });
  }
  return NextResponse.json({ error: failure.error }, { status: STATUS[failure.error] });
}
