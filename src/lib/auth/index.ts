import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDatabase, type Database } from "../db/client";
import * as authSchema from "../db/auth-schema";
import { resolveLocale } from "../../i18n/config";
import { getMailer } from "../mail/mailer";
import { emailVerificationMail, passwordResetMail } from "../mail/mail-templates";
import { findUserById, isDisplayNameTaken } from "../repositories/users-repository";
import { MEMBER_ROLES } from "./roles";
import { recordActivity } from "../activity/activity-log";
import { recordFailedSignIn, recordPasswordChange, recordSignIn } from "../activity/auth-activity";
import { SETUP_REQUIRED } from "@/lib/setup/setup-codes";
import { hasAnyAccount } from "@/lib/setup/setup-service";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@mi/core/rules";
import { displayNameProblem, NAME_TAKEN, profileChangeProblem } from "../users/profile-rules";

/** Error code of a sign-in refused because an admin deactivated the account. */
export const ACCOUNT_DISABLED = "ACCOUNT_DISABLED";

/** Mails go out in the language of the browser that asked for them. */
function localeOf(request: Request | undefined) {
  return resolveLocale({ acceptLanguage: request?.headers.get("accept-language") });
}

/** What a deactivated account may still do: learn about its state, and sign out. */
const ALLOWED_WHEN_DISABLED = new Set(["/get-session", "/sign-out"]);

type AuthContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/**
 * Signing up and changing the profile: the name must be usable and not used by another account, and the picture
 * cannot be set this way (see profile-rules). The database check here is what counts; the form only asks ahead.
 */
async function checkDisplayName(db: Database, ctx: AuthContext): Promise<void> {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  const problem = ctx.path === "/update-user" ? profileChangeProblem(body) : displayNameProblem(body.name);
  if (problem) throw new APIError("BAD_REQUEST", { message: problem });
  if (typeof body.name !== "string") return;
  const self = ctx.path === "/update-user" ? (await getSessionFromCtx(ctx))?.user.id : undefined;
  if (await isDisplayNameTaken(db, body.name, self)) {
    throw new APIError("BAD_REQUEST", { message: "This name is already taken", code: NAME_TAKEN });
  }
}

/**
 * Secure cookies in production, unless the app is explicitly served over plain http (the browser tests on
 * localhost): Safari and other WebKit browsers drop secure cookies there, Chromium does not.
 */
export function secureCookiesFor(nodeEnv: string | undefined, baseUrl: string | undefined): boolean {
  return nodeEnv === "production" && !baseUrl?.startsWith("http://");
}

function createAuth(db: Database) {
  const requireEmailVerification = process.env.AUTH_REQUIRE_EMAIL_VERIFICATION === "true";
  const previewBaseUrl = process.env.VERCEL === "1"
    && process.env.VERCEL_ENV === "preview"
    && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : undefined;

  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: previewBaseUrl ?? process.env.BETTER_AUTH_URL,
    advanced: { useSecureCookies: secureCookiesFor(process.env.NODE_ENV, previewBaseUrl ?? process.env.BETTER_AUTH_URL) },
    user: {
      additionalFields: {
        role: {
          type: [...MEMBER_ROLES],
          required: false,
          defaultValue: "user",
          input: false,
        },
        disabledAt: {
          type: "date",
          required: false,
          input: false,
        },
        // Read by the settings; changed through /api/account/privacy only.
        showNameOnPublicPatches: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      requireEmailVerification,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: async ({ user }) => {
        await recordPasswordChange({ db, mailer: getMailer }, user.id, "reset");
      },
      sendResetPassword: async ({ user, url }, request) => {
        await getMailer().send({ email: user.email, name: user.name }, passwordResetMail(localeOf(request), url));
      },
    },
    emailVerification: {
      sendOnSignUp: requireEmailVerification,
      sendOnSignIn: requireEmailVerification,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }, request) => {
        await getMailer().send({ email: user.email, name: user.name }, emailVerificationMail(localeOf(request), url));
      },
    },
    // Matches the countdown of "send again" in VerificationSent, with room for one retry.
    // Counted in the database (table rateLimit), so the limits hold across all serverless instances.
    rateLimit: { enabled: true, storage: "database", customRules: { "/send-verification-email": { window: 60, max: 2 } } },
    hooks: {
      // A deactivated account keeps its session (so the app can tell it why), but may not use it for anything else.
      before: createAuthMiddleware(async (ctx) => {
        // Until the setup has created the owner, nobody registers: the first account is always the owner's.
        if (ctx.path === "/sign-up/email" && !(await hasAnyAccount(db))) {
          throw new APIError("FORBIDDEN", { message: "This instance is not set up yet", code: SETUP_REQUIRED });
        }
        if (ctx.path === "/update-user" || ctx.path === "/sign-up/email") await checkDisplayName(db, ctx);
        if (ctx.path === "/sign-out") {
          // Recorded before: afterwards the session is gone.
          const leaving = await getSessionFromCtx(ctx);
          if (leaving) await recordActivity(db, { action: "auth.sign-out", actorId: leaving.user.id });
        }
        if (ALLOWED_WHEN_DISABLED.has(ctx.path)) return;
        const current = await getSessionFromCtx(ctx);
        if (current?.user && (current.user as { disabledAt?: unknown }).disabledAt) {
          throw new APIError("FORBIDDEN", { message: "Account disabled", code: ACCOUNT_DISABLED });
        }
      }),
      // The activity log: what succeeded or failed (see auth-activity).
      after: createAuthMiddleware(async (ctx) => {
        const failed = ctx.context.returned instanceof APIError;
        if (ctx.path === "/sign-in/email" && failed) await recordFailedSignIn(db, (ctx.body as { email?: unknown } | undefined)?.email);
        if (failed) return;
        const userId = ctx.context.newSession?.user.id ?? ctx.context.session?.user.id;
        if (!userId) return;
        if (ctx.path === "/change-password") await recordPasswordChange({ db, mailer: getMailer }, userId, "change");
        if (ctx.path === "/update-user") await recordActivity(db, { action: "account.profile", actorId: userId, details: { name: "changed" } });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (created) => {
            await recordActivity(db, { action: "auth.sign-up", actorId: created.id });
          },
        },
      },
      session: {
        create: {
          // Not for the new session a password change starts: that is recorded as the change.
          after: async (session, context) => {
            if (context?.path === "/change-password") return;
            await recordSignIn({ db, mailer: getMailer }, session);
          },
          // A deactivated account gets no new session, whichever way it signs in.
          before: async (session) => {
            const account = await findUserById(db, session.userId);
            if (account?.disabledAt) throw new APIError("FORBIDDEN", { message: "Account disabled", code: ACCOUNT_DISABLED });
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

let instance: Promise<ReturnType<typeof createAuth>> | undefined;

/** Created on first use, so importing this module does not require BETTER_AUTH_SECRET (e.g. during the build). */
export function getAuth() {
  instance ??= getDatabase()
    .then(({ db }) => createAuth(db))
    .catch((error: unknown) => {
      instance = undefined;
      throw error;
    });
  return instance;
}
