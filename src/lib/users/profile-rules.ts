import { profileChangeProblem as nameChangeProblem } from "@mi/core/rules";

/**
 * The app's rules on top of `@mi/core/rules`: what an account may change about itself through Better Auth's
 * update-user is its display name only. The picture goes through /api/account/avatar, so it is always an uploaded,
 * checked file and never a foreign link. Answers why a change is refused, or null.
 */
export function profileChangeProblem(body: unknown): string | null {
  if (typeof body === "object" && body !== null && "image" in body) return "Change the picture through /api/account/avatar";
  return nameChangeProblem(body);
}

/** Error code when another account already uses the display name (compared without case and outer spaces). */
export const NAME_TAKEN = "NAME_TAKEN";
