"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { MessageKey } from "@/i18n/messages";

/** How long typing has to pause before the name is checked. */
export const NAME_CHECK_DELAY_MS = 400;

/**
 * "unchanged": the account's own current name. "unknown": blank, or the check could not be done (saving checks
 * anyway).
 */
export type NameAvailability = "unchanged" | "unknown" | "checking" | "available" | "taken";

/**
 * Checks while typing whether a display name is free, after a short pause and only for the latest text. Saving
 * checks again on the server, so this only tells early.
 */
export function useNameAvailability(name: string, currentName?: string): NameAvailability {
  const trimmed = name.trim();
  const skip = !trimmed || trimmed === currentName?.trim();
  const [result, setResult] = useState<{ name: string; state: "available" | "taken" | "unknown" } | null>(null);

  useEffect(() => {
    if (skip) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const answer = await api.account.nameAvailable(trimmed, controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      setResult({ name: trimmed, state: !answer?.ok || answer.data.reason ? "unknown" : answer.data.available ? "available" : "taken" });
    }, NAME_CHECK_DELAY_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [trimmed, skip]);

  if (!trimmed) return "unknown";
  if (skip) return "unchanged";
  return result?.name === trimmed ? result.state : "checking";
}

/** What a name field says below itself for the check, and whether that is an error. */
export function nameAvailabilityHint(state: NameAvailability): { key: MessageKey; error: boolean } | null {
  if (state === "checking") return { key: "account.nameChecking", error: false };
  if (state === "available") return { key: "account.nameFree", error: false };
  if (state === "taken") return { key: "account.nameTaken", error: true };
  return null;
}
