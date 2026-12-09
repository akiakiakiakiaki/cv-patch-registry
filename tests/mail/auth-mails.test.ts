// @vitest-environment node
import { describe, expect, it } from "vitest";
import { appAuthMails } from "@/lib/mail/auth-mails";

const URL = "https://app.example/link?token=a&b=1";
const data = { user: { email: "ada@example.test", name: "Ada" }, url: URL, appName: "CV Patch Registry" };

const EXPECTED = [
  {
    template: "verifyEmail",
    locale: "de",
    subject: "Bitte bestätige deine E-Mail-Adresse",
    text: `E-Mail-Adresse bestätigen

Danke für deine Anmeldung. Bestätige deine E-Mail-Adresse, dann kannst du loslegen.

E-Mail-Adresse bestätigen: ${URL}

Wenn du dich nicht angemeldet hast, kannst du diese Mail ignorieren.`,
  },
  {
    template: "verifyEmail",
    locale: "en",
    subject: "Please confirm your email address",
    text: `Confirm your email address

Thanks for signing up. Confirm your email address and you are ready to go.

Confirm email address: ${URL}

If you did not sign up, you can ignore this mail.`,
  },
  {
    template: "resetPassword",
    locale: "de",
    subject: "Passwort zurücksetzen",
    text: `Passwort zurücksetzen

Über den Link legst du ein neues Passwort fest. Er gilt eine Stunde.

Neues Passwort festlegen: ${URL}

Wenn du das nicht angefordert hast, bleibt dein Passwort unverändert.`,
  },
  {
    template: "resetPassword",
    locale: "en",
    subject: "Reset your password",
    text: `Reset your password

Set a new password with this link. It is valid for one hour.

Set a new password: ${URL}

If you did not ask for this, your password stays as it is.`,
  },
  {
    template: "alreadyRegistered",
    locale: "de",
    subject: "Du hast bereits ein Konto",
    text: `Du hast bereits ein Konto

Jemand wollte sich mit deiner E-Mail-Adresse registrieren, für die es schon ein Konto gibt. Wenn du dein Passwort nicht mehr weißt, kannst du ein neues festlegen.

Passwort vergessen: ${URL}

Wenn du das nicht warst, kannst du diese Mail ignorieren. Dein Konto bleibt unverändert.`,
  },
  {
    template: "alreadyRegistered",
    locale: "en",
    subject: "You already have an account",
    text: `You already have an account

Someone tried to sign up with your email address, which already has an account. If you no longer know your password, you can set a new one.

Forgot password: ${URL}

If this was not you, you can ignore this mail. Your account stays as it is.`,
  },
] as const;

describe("auth mails", () => {
  it.each(EXPECTED)("$template in $locale has the app's subject, text and layout", ({ template, locale, subject, text }) => {
    const mail = appAuthMails[template](locale, data);
    expect(mail.subject).toBe(subject);
    expect(mail.text).toBe(text);
    expect(mail.html).toContain('href="https://app.example/link?token=a&amp;b=1"');
    expect(mail.html).toContain("CV Patch Registry");
  });
});
