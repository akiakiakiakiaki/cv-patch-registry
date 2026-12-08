import { createHash, timingSafeEqual } from "node:crypto";
import { SETUP_TOKEN_MIN_LENGTH } from "@/lib/setup/setup-token-rules";

export type SetupTokenState = "missing" | "too-short" | "ok";

/** Whether the instance has a usable SETUP_TOKEN. */
export function setupTokenState(token: string | undefined): SetupTokenState {
  const trimmed = token?.trim() ?? "";
  if (!trimmed) return "missing";
  return trimmed.length < SETUP_TOKEN_MIN_LENGTH ? "too-short" : "ok";
}

/**
 * Whether `given` is the instance's setup token. Compared as hashes in constant time, so neither the length nor the
 * first differing character shows in how long the answer takes. Never true without a usable token.
 */
export function matchesSetupToken(given: string, token: string | undefined): boolean {
  if (setupTokenState(token) !== "ok") return false;
  const digest = (value: string) => createHash("sha256").update(value.trim()).digest();
  return timingSafeEqual(digest(given), digest(token!));
}
