/** Password length every account needs (sign-up, change, setup); Better Auth's longest is 128. */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/** Longest display name; it is shown in the header, lists and next to public patches. Checked by the server too. */
export const MAX_NAME_LENGTH = 80;

/**
 * What an account may change about itself through Better Auth's update-user: its display name, not blank and not too
 * long. The picture goes through /api/account/avatar only, so it is always an uploaded, checked file and never a
 * foreign link. Answers why a change is refused, or null.
 */
export function profileChangeProblem(body: unknown): string | null {
  const change = (body ?? {}) as Record<string, unknown>;
  if ("image" in change) return "Change the picture through /api/account/avatar";
  return "name" in change ? displayNameProblem(change.name) : null;
}

/** Why a display name cannot be used as such (blank or too long), or null. Whether it is free is checked apart. */
export function displayNameProblem(name: unknown): string | null {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return !trimmed || trimmed.length > MAX_NAME_LENGTH ? "Invalid name" : null;
}

/** Error code when another account already uses the display name (compared without case and outer spaces). */
export const NAME_TAKEN = "NAME_TAKEN";
