import type { AuthHooks } from "@mi/auth";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { INVALID_NAME } from "@mi/core/rules";
import { recordActivity } from "../activity/activity-log";
import { recordFailedSignIn, recordPasswordChange, recordSignIn } from "../activity/auth-activity";
import type { Database } from "../db/client";
import type { Mailer } from "../mail/mailer";
import { isDisplayNameTaken } from "../repositories/users-repository";
import { SETUP_REQUIRED } from "../setup/setup-codes";
import { hasAnyAccount } from "../setup/setup-service";
import { displayNameProblem, NAME_TAKEN, profileChangeProblem } from "../users/profile-rules";

type Deps = { db: Database; mailer: () => Mailer };

/** What the before hook of a password reset leaves for the after hook. */
type ResetContext = { patchRegistryResetUserId?: string | undefined };

/** The app's `hooks` for `createAuth`: the display name rule and the activity entries the events carry enough for. */
export function patchRegistryHooks({ db, mailer }: Deps): AuthHooks {
  return {
    validateProfile: async ({ name, userId }) => ((await isDisplayNameTaken(db, name, userId)) ? NAME_TAKEN : null),
    // Sign-ins, failed sign-ins and resets are recorded by the plugin: their events are missing or carry too little.
    onEvent: async ({ type, method, userId }) => {
      if (!userId) return;
      if (type === "sign-up") await recordActivity(db, { action: "auth.sign-up", actorId: userId });
      if (type === "sign-out") await recordActivity(db, { action: "auth.sign-out", actorId: userId });
      if (type === "password-changed" && method === "change") await recordPasswordChange({ db, mailer }, userId, "change");
    },
  };
}

/** The app's own auth rules, on top of what `createAuth` enforces itself. */
export function patchRegistryAuth({ db, mailer }: Deps): BetterAuthPlugin {
  return {
    id: "patch-registry-auth",
    // Read by the settings; changed through /api/account/privacy only.
    schema: { user: { fields: { showNameOnPublicPatches: { type: "boolean", required: false, defaultValue: true, input: false } } } },
    init: () => ({
      options: {
        databaseHooks: {
          session: {
            create: {
              // Every new session is a sign-in (also after sign-up or the verification link), except the one a
              // password change starts: that is recorded as the change.
              after: async (session, context) => {
                if (context?.path === "/change-password") return;
                await recordSignIn({ db, mailer }, session);
              },
            },
          },
        },
      },
    }),
    hooks: {
      before: [
        {
          // Until the setup has created the owner, nobody registers: the first account is always the owner's.
          matcher: (ctx) => ctx.path === "/sign-up/email",
          handler: createAuthMiddleware(async () => {
            if (!(await hasAnyAccount(db))) throw new APIError("FORBIDDEN", { message: "This instance is not set up yet", code: SETUP_REQUIRED });
          }),
        },
        {
          // The picture goes through /api/account/avatar only (see profile-rules).
          matcher: (ctx) => ctx.path === "/update-user",
          handler: createAuthMiddleware(async (ctx) => {
            // Hooks see the body before it is validated: it may be any JSON value.
            const body = ctx.body as unknown;
            if (typeof body === "object" && body !== null && "image" in body) throw new APIError("BAD_REQUEST", { message: profileChangeProblem(body)! });
          }),
        },
        {
          // The library counts the name limit in code points; the app also keeps it in UTF-16 units (profile-rules).
          matcher: (ctx) => ctx.path === "/sign-up/email" || ctx.path === "/update-user",
          handler: createAuthMiddleware(async (ctx) => {
            const name = (ctx.body as { name?: unknown } | undefined)?.name;
            const problem = typeof name === "string" ? displayNameProblem(name) : null;
            if (problem) throw new APIError("BAD_REQUEST", { code: INVALID_NAME, message: problem });
          }),
        },
        {
          // Whose password a reset sets is only known from its token, which the reset consumes.
          matcher: (ctx) => ctx.path === "/reset-password",
          handler: createAuthMiddleware(async (ctx) => {
            const token = (ctx.body as { token?: unknown } | undefined)?.token || (ctx.query as { token?: unknown } | undefined)?.token;
            if (typeof token !== "string" || !token) return;
            const found = await ctx.context.internalAdapter.findVerificationValue(`reset-password:${token}`).catch(() => {
              console.error("[activity] password reset not recorded");
              return null;
            });
            (ctx.context as ResetContext).patchRegistryResetUserId = found?.value;
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => ctx.path === "/sign-in/email" || ctx.path === "/reset-password" || ctx.path === "/update-user",
          handler: createAuthMiddleware(async (ctx) => {
            const failed = ctx.context.returned instanceof APIError;
            // The event has no address, which is what finds the account the attempt was for.
            if (ctx.path === "/sign-in/email" && failed) await recordFailedSignIn(db, (ctx.body as { email?: unknown } | undefined)?.email);
            if (failed) return;
            if (ctx.path === "/reset-password") {
              const userId = (ctx.context as ResetContext).patchRegistryResetUserId;
              if (userId) await recordPasswordChange({ db, mailer }, userId, "reset");
            }
            if (ctx.path === "/update-user") {
              const userId = ctx.context.newSession?.user.id ?? ctx.context.session?.user.id;
              if (userId) await recordActivity(db, { action: "account.profile", actorId: userId, details: { name: "changed" } });
            }
          }),
        },
      ],
    },
  };
}
