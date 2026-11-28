import { api } from "@/lib/api/client";
import type { ConfirmOptions, PromptOptions } from "@/components/confirm-dialog/ConfirmDialog";

export type PasswordGrantProblem = "wrong-password" | "too-many-attempts" | "failed";

export class PasswordGrantError extends Error {
  constructor(readonly problem: PasswordGrantProblem) {
    super(`Password check failed: ${problem}`);
  }
}

/** Kept for this page view only (never stored), so a few protected actions in a row ask for the password once. */
let cached: { grant: string; expiresAt: number } | null = null;
/** A grant about to expire is not reused: the action could take a moment. */
const EXPIRY_MARGIN_MS = 60_000;

/** The grant of a recent password check that is still good, or null. */
export function cachedPasswordGrant(now = Date.now()): string | null {
  return cached && cached.expiresAt - EXPIRY_MARGIN_MS > now ? cached.grant : null;
}

export function forgetPasswordGrant(): void {
  cached = null;
}

/** Checks the password on the server and keeps the grant; throws PasswordGrantError. */
export async function requestPasswordGrant(password: string): Promise<string> {
  const answer = await api.account.confirmPassword(password);
  if (answer.ok) {
    cached = answer.data;
    return answer.data.grant;
  }
  throw new PasswordGrantError(answer.error === "wrong-password" || answer.error === "too-many-attempts" ? answer.error : "failed");
}

/**
 * The grant for a protected action: the kept one, or the password asked for with the dialogs of useConfirmDialog
 * (`options` as a password prompt). With `confirmWhenKept`, a kept grant still shows the dialog, without the
 * password field: for destructive actions that are always confirmed. Null when cancelled; throws
 * PasswordGrantError for a wrong password.
 */
export async function obtainPasswordGrant(
  dialogs: { confirm: (options: ConfirmOptions) => Promise<boolean>; prompt: (options: PromptOptions) => Promise<string | null> },
  options: Omit<PromptOptions, "secret">,
  { confirmWhenKept = false }: { confirmWhenKept?: boolean } = {},
): Promise<string | null> {
  const kept = cachedPasswordGrant();
  if (kept) {
    if (!confirmWhenKept) return kept;
    const { label: _label, initialValue: _initial, maxLength: _max, emptyHint: _hint, username: _username, ...confirmation } = options;
    return (await dialogs.confirm(confirmation)) ? kept : null;
  }
  const password = await dialogs.prompt({ ...options, secret: true });
  return password === null ? null : requestPasswordGrant(password);
}
