import { createMailer, readMailConfig, type Mailer, type MailConfig } from "@mi/mail";

export type { Mailer } from "@mi/mail";

/** Sender name when MAIL_FROM_NAME is unset (the library's own default is "No Reply"). */
export const APP_SENDER_NAME = "CV Patch Registry";

/** The library's mail settings with the app's sender-name default. See .env.example for the variables. */
export function readAppMailConfig(env: Readonly<Record<string, string | undefined>> = process.env): MailConfig {
  const config = readMailConfig(env);
  return { ...config, from: { ...config.from, name: env.MAIL_FROM_NAME?.trim() || APP_SENDER_NAME } };
}

let instance: Mailer | undefined;

/** The app's mailer, configured on first use, so a missing setting only fails when a mail is due. */
export function getMailer(): Mailer {
  instance ??= createMailer(readAppMailConfig());
  return instance;
}
