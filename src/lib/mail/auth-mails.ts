import type { AuthMails } from "@mi/auth/mails";
import { alreadyRegisteredMail, emailVerificationMail, passwordResetMail } from "./mail-templates";

/** The app's texts for the mails the auth library sends. */
export const appAuthMails: AuthMails = {
  verifyEmail: (locale, { url }) => emailVerificationMail(locale, url),
  resetPassword: (locale, { url }) => passwordResetMail(locale, url),
  alreadyRegistered: (locale, { url }) => alreadyRegisteredMail(locale, url),
};
