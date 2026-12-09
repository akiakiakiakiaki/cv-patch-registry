import { afterEach, describe, expect, it, vi } from "vitest";
import { BrevoMailProvider, ConfigError, ConsoleMailProvider, MailDeliveryError, MemoryMailProvider, createMailer, mailEach, readMailConfig } from "@mi/mail";
import { APP_SENDER_NAME, readAppMailConfig } from "@/lib/mail/mailer";
import { backupExportedMail, passwordLockedMail, backupRestoredMail, emailVerificationMail, passwordResetMail, synthPendingMail } from "@/lib/mail/mail-templates";
import { translate } from "@/i18n/messages";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("mail settings", () => {
  it("prints mails to the console outside production unless configured otherwise", () => {
    const config = readMailConfig({ NODE_ENV: "development" });
    expect(config.provider).toBeInstanceOf(ConsoleMailProvider);
    expect(config.from.email).toBe("noreply@localhost");
  });

  it("keeps the app's sender name when MAIL_FROM_NAME is unset or blank", () => {
    expect(APP_SENDER_NAME).toBe("CV Patch Registry");
    expect(readAppMailConfig({ NODE_ENV: "development" }).from).toEqual({ email: "noreply@localhost", name: "CV Patch Registry" });
    expect(readAppMailConfig({ MAIL_FROM_NAME: "   " }).from.name).toBe("CV Patch Registry");
    expect(readAppMailConfig({ MAIL_FROM_NAME: "Patches" }).from.name).toBe("Patches");
  });

  it("needs a provider in production and everything that provider needs", () => {
    expect(() => readMailConfig({ NODE_ENV: "production" })).toThrow(ConfigError);
    expect(() => readMailConfig({ NODE_ENV: "production", MAIL_PROVIDER: "brevo", MAIL_FROM_ADDRESS: "noreply@example.com" })).toThrow("BREVO_API_KEY");
    expect(() => readMailConfig({ MAIL_PROVIDER: "brevo", BREVO_API_KEY: "k" })).toThrow("MAIL_FROM_ADDRESS");
    expect(() => readMailConfig({ MAIL_PROVIDER: "carrier-pigeon" })).toThrow("MAIL_PROVIDER");
    const brevo = readAppMailConfig({ NODE_ENV: "production", MAIL_PROVIDER: "brevo", BREVO_API_KEY: "k", MAIL_FROM_ADDRESS: "noreply@example.com", MAIL_FROM_NAME: "Patches" });
    expect(brevo.provider).toBeInstanceOf(BrevoMailProvider);
    expect(brevo.from).toEqual({ email: "noreply@example.com", name: "Patches" });
  });

  it("refuses console mail in production unless MAIL_ALLOW_DEV_PROVIDER=true", () => {
    expect(() => readMailConfig({ NODE_ENV: "production", MAIL_PROVIDER: "console" })).toThrow("MAIL_PROVIDER");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const allowed = readMailConfig({ NODE_ENV: "production", MAIL_PROVIDER: "console", MAIL_ALLOW_DEV_PROVIDER: "true" });
    expect(allowed.provider).toBeInstanceOf(ConsoleMailProvider);
  });
});

describe("Brevo", () => {
  const message = { to: { email: "ada@example.test", name: "Ada" }, subject: "Hi", text: "Hello", html: "<p>Hello</p>" };
  const from = { email: "noreply@example.com", name: "Patches" };

  it("sends through the transactional API with the API key", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ messageId: "m1" }), { status: 201 }));
    await new BrevoMailProvider("secret-key", { fetch: fetchMock }).send(message, from);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers).toMatchObject({ "api-key": "secret-key", "content-type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { email: "noreply@example.com", name: "Patches" },
      to: [{ email: "ada@example.test", name: "Ada" }],
      subject: "Hi",
      textContent: "Hello",
      htmlContent: "<p>Hello</p>",
    });
  });

  it("sends attachments base64-encoded", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 201 }));
    const attachments = [{ name: "data.zip", content: new TextEncoder().encode("PK") }];
    await new BrevoMailProvider("secret-key", { fetch: fetchMock }).send({ ...message, attachments }, from);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init.body)).attachment).toEqual([{ name: "data.zip", content: "UEs=" }]);
  });

  it("reports a refused mail with Brevo's code only, never its message", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"code":"unauthorized","message":"Key not found"}', { status: 401 }));
    const sending = new BrevoMailProvider("wrong", { fetch: fetchMock }).send(message, from);
    await expect(sending).rejects.toBeInstanceOf(MailDeliveryError);
    await expect(sending).rejects.toThrow("brevo did not accept the mail: status 401 (code unauthorized)");
  });
});

describe("mailer", () => {
  it("sends the app's content through the configured provider and sender", async () => {
    const provider = new MemoryMailProvider();
    const mailer = createMailer({ provider, from: { email: "noreply@example.com", name: "Patches" } });
    await mailer.send({ email: "ada@example.test" }, passwordResetMail("en", "https://app.example/reset"));
    expect(provider.inbox()).toEqual([
      expect.objectContaining({ to: { email: "ada@example.test" }, subject: "Reset your password", from: { email: "noreply@example.com", name: "Patches" } }),
    ]);
  });

  it("reports each failed recipient and still sends to the others", async () => {
    const provider = new MemoryMailProvider();
    const mailer = createMailer({ provider, from: { email: "noreply@example.com", name: "Patches" } });
    provider.failNext();
    const result = await mailEach(mailer, [{ email: "first@example.test" }, { email: "second@example.test" }], passwordResetMail("en", "https://x"));
    expect(result).toEqual({ sent: 1, failed: [{ email: "first@example.test", code: "MAIL_DELIVERY_FAILED" }] });
    expect(provider.inbox().map((mail) => mail.to.email)).toEqual(["second@example.test"]);
  });
});

describe("mail texts", () => {
  it("are in the reader's language, with the link as a button and as text", () => {
    const de = emailVerificationMail("de", "https://app.example/verify?token=a&b=1");
    expect(de.subject).toBe("Bitte bestätige deine E-Mail-Adresse");
    expect(de.text).toContain("https://app.example/verify?token=a&b=1");
    expect(de.html).toContain('href="https://app.example/verify?token=a&amp;b=1"');
    expect(emailVerificationMail("en", "https://x").subject).toBe("Please confirm your email address");
  });

  it("escape what users typed", () => {
    const mail = synthPendingMail("en", { synthName: "<b>Evil</b>", creatorName: "Ada", creatorEmail: "ada@example.test", reviewUrl: "https://app.example/admin/synths" });
    expect(mail.subject).toBe("New synth awaits approval: <b>Evil</b>");
    expect(mail.html).toContain("&lt;b&gt;Evil&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Evil</b>");
    expect(mail.text).toContain("Ada (ada@example.test) created the synth “<b>Evil</b>”");
  });

  it("come from the language files with every placeholder filled", () => {
    for (const locale of ["de", "en"] as const) {
      const details = { synthName: "Proton", creatorName: "Ada", creatorEmail: "ada@example.test", reviewUrl: "https://x/admin" };
      const owner = { name: "Olli", email: "olli@example.test", at: new Date("2026-11-28T09:15:00Z") };
      const mails = [
        emailVerificationMail(locale, "https://x"),
        passwordResetMail(locale, "https://x"),
        synthPendingMail(locale, details),
        backupExportedMail(locale, owner),
        backupRestoredMail(locale, { ...owner, backupCreatedAt: "2026-11-27T10:00:00.000Z" }),
        passwordLockedMail(locale, { ...owner, lockedUntil: new Date("2026-11-28T09:30:00Z") }),
      ];
      for (const mail of mails) {
        expect(`${mail.subject}\n${mail.text}\n${mail.html}`).not.toMatch(/\{\w+\}|mail\.\w/);
      }
      expect(passwordResetMail(locale, "https://x").subject).toBe(translate(locale, "mail.reset.subject"));
      expect(synthPendingMail(locale, details).html).toContain(translate(locale, "brand.title"));
    }
  });

  it("tell owners who handled a backup and when, in UTC", () => {
    const mail = backupRestoredMail("de", { name: "Olli", email: "olli@example.test", at: new Date("2026-11-28T09:15:00Z"), backupCreatedAt: "2026-11-27T10:00:00.000Z" });
    expect(mail.subject).toBe("Ein Backup wurde eingespielt");
    expect(mail.text).toContain("Olli (olli@example.test) hat am 2026-11-28 09:15 (UTC) das Backup vom 2026-11-27 10:00 eingespielt.");
    expect(mail.text).toContain("Warst du das nicht?");
  });
});
