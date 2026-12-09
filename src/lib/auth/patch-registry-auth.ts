import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { INVALID_NAME } from "@mi/core/rules";
import { displayNameProblem } from "../users/profile-rules";

/** The app's own auth rules, on top of what `createAuth` enforces itself. */
export function patchRegistryAuth(): BetterAuthPlugin {
  return {
    id: "patch-registry-auth",
    hooks: {
      before: [
        {
          // The library counts the name limit in code points; the app also keeps it in UTF-16 units (profile-rules).
          matcher: (ctx) => ctx.path === "/sign-up/email" || ctx.path === "/update-user",
          handler: createAuthMiddleware(async (ctx) => {
            const name = (ctx.body as { name?: unknown } | undefined)?.name;
            const problem = typeof name === "string" ? displayNameProblem(name) : null;
            if (problem) throw new APIError("BAD_REQUEST", { code: INVALID_NAME, message: problem });
          }),
        },
      ],
    },
  };
}
