import { createAuth, readAuthConfig, type CreateAuthOptions } from "@mi/auth";
import { readHttpConfig } from "@mi/http";
import { nextAuthPlugins } from "@mi/next";
import { after } from "next/server";
import { APP_SENDER_NAME, getMailer, type Mailer } from "../mail/mailer";
import { appAuthMails } from "../mail/auth-mails";
import { getDatabase, type Database } from "../db/client";
import * as authSchema from "../db/auth-schema";
import { patchRegistryAuth, patchRegistryHooks } from "./patch-registry-auth";

/**
 * The environment `readAuthConfig` reads, with the two things the library leaves to the app: a Vercel preview has a
 * new address per deployment, so it is derived; and outside production e-mail verification stays off unless set
 * (the library would switch it on).
 */
function authEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result = { ...env };
  if (env.VERCEL === "1" && env.VERCEL_ENV === "preview" && env.VERCEL_URL) result.BETTER_AUTH_URL = `https://${env.VERCEL_URL}`;
  if (env.NODE_ENV !== "production" && !env.AUTH_REQUIRE_EMAIL_VERIFICATION?.trim()) result.AUTH_REQUIRE_EMAIL_VERIFICATION = "false";
  return result;
}

/** The auth settings, and the page the "already registered" mail links to. */
function authSettings(env: NodeJS.ProcessEnv) {
  const config = readAuthConfig(authEnv(env));
  return { config, forgotPasswordUrl: new URL("/forgot-password", config.baseUrl).toString() };
}

/** Configured on the first mail, so a missing mail setting does not stop sign-ins. */
const mailer: Mailer = { send: (to, content) => getMailer().send(to, content) };

function authOptions(db: Database): CreateAuthOptions {
  const rules = { db, mailer: getMailer };
  return {
    db,
    tables: authSchema,
    mailer,
    ...authSettings(process.env),
    appName: APP_SENDER_NAME,
    mails: appAuthMails,
    clientIpHeader: readHttpConfig().clientIpHeader,
    // Mails leave after the response; `after` keeps a serverless function alive until they are sent.
    defer: (task) => after(task),
    hooks: patchRegistryHooks(rules),
    // App rules go into patchRegistryAuth. The Next.js cookie plugin must stay last.
    plugins: [patchRegistryAuth(rules), ...nextAuthPlugins()],
  };
}

let instance: Promise<ReturnType<typeof createAuth>> | undefined;

/** Created on first use, so importing this module does not require BETTER_AUTH_SECRET (e.g. during the build). */
export function getAuth() {
  instance ??= getDatabase()
    .then(({ db }) => createAuth(authOptions(db)))
    .catch((error: unknown) => {
      instance = undefined;
      throw error;
    });
  return instance;
}
