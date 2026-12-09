import { displayNameProblem as libraryNameProblem, MAX_NAME_LENGTH } from "@mi/core/rules";

/**
 * The app's rules on top of `@mi/core/rules`, shared by the server checks and the forms.
 *
 * Why a display name cannot be used as such, or null. The library counts the length limit in code points; the app
 * also keeps it in UTF-16 units (what `maxLength` of an input counts), so emoji cannot make a name longer.
 */
export function displayNameProblem(name: unknown): string | null {
  if (typeof name === "string" && name.trim().length > MAX_NAME_LENGTH) return "Invalid name";
  return libraryNameProblem(name);
}

/**
 * What an account may change about itself through Better Auth's update-user is its display name only. The picture goes
 * through /api/account/avatar, so it is always an uploaded, checked file and never a foreign link. Answers why a
 * change is refused, or null.
 */
export function profileChangeProblem(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  if ("image" in body) return "Change the picture through /api/account/avatar";
  return "name" in body ? displayNameProblem(body.name) : null;
}

/** Error code when another account already uses the display name (compared without case and outer spaces). */
export const NAME_TAKEN = "NAME_TAKEN";
