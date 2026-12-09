// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setUpInstance } from "../helpers/set-up-instance";

const state = vi.hoisted(() => ({ deferred: [] as Array<() => Promise<unknown>> }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => void state.deferred.push(task),
}));

const PASSWORD = "correct-horse-battery";
let client = 0;
let route: typeof import("@/app/api/auth/[...all]/route");

/** Every request comes from its own address, so the rate limits do not get in the way. */
function post(path: string, body: unknown, acceptLanguage: string): Promise<Response> {
  client += 1;
  return route.POST(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-real-ip": `10.1.0.${client}`, "accept-language": acceptLanguage },
      body: JSON.stringify(body),
    }),
  );
}

const signUp = (email: string, name: string, acceptLanguage: string) => post("/sign-up/email", { name, email, password: PASSWORD }, acceptLanguage);

async function runDeferred() {
  await Promise.all(state.deferred.splice(0).map((task) => task()));
}

/** Sends what the requests left for after the response and returns the mails. */
async function deliverMails() {
  const { ConsoleMailProvider } = await import("@mi/mail");
  const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockResolvedValue(undefined);
  await runDeferred();
  const mails = send.mock.calls.map(([mail]) => mail);
  send.mockRestore();
  return mails;
}

beforeAll(async () => {
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DB_PGLITE_DIR", "memory://");
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-that-is-long-enough-for-better-auth-0123456789");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("HTTP_CLIENT_IP_HEADER", "x-real-ip");
  vi.stubEnv("AUTH_REQUIRE_EMAIL_VERIFICATION", "true");
  const { ensureDatabase, getDatabase } = await import("@/lib/db/client");
  await ensureDatabase();
  await setUpInstance((await getDatabase()).db);
  route = await import("@/app/api/auth/[...all]/route");
});

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("auth mails of the routes", () => {
  it.each([
    { language: "de-DE,de;q=0.9", tag: "de", verify: "Bitte bestätige deine E-Mail-Adresse", again: "Du hast bereits ein Konto", reset: "Passwort zurücksetzen" },
    { language: "fr,en;q=0.8", tag: "en", verify: "Please confirm your email address", again: "You already have an account", reset: "Reset your password" },
  ])("are the app's texts in the request's language ($tag)", async ({ language, tag, verify, again, reset }) => {
    const email = `mails-${tag}@example.test`;
    await signUp(email, `Mails ${tag}`, language);
    expect(await deliverMails()).toMatchObject([{ to: { email }, subject: verify }]);

    await signUp(email, `Second ${tag}`, language);
    const repeated = await deliverMails();
    expect(repeated).toMatchObject([{ to: { email }, subject: again }]);
    expect(repeated[0]!.text).toContain("http://localhost:3000/forgot-password");
    expect(repeated[0]!.html).toContain('href="http://localhost:3000/forgot-password"');

    await post("/request-password-reset", { email, redirectTo: "/reset-password" }, language);
    expect(await deliverMails()).toMatchObject([{ to: { email }, subject: reset }]);
  });

  it("do not fail the request when the provider fails, and the log names no address", async () => {
    const { ConsoleMailProvider, MailDeliveryError } = await import("@mi/mail");
    const email = "undeliverable@example.test";
    const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockRejectedValue(new MailDeliveryError("console", `refused ${email}`));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const requests = [
      () => signUp(email, "Undeliverable", "en"),
      () => signUp(email, "Undeliverable Again", "en"),
      () => post("/request-password-reset", { email, redirectTo: "/reset-password" }, "en"),
    ];
    for (const request of requests) {
      expect((await request()).status).toBe(200);
      await runDeferred();
    }
    expect(send).toHaveBeenCalledTimes(requests.length);
    const logged = error.mock.calls.map((call) => call.join(" "));
    expect(logged.filter((line) => line.startsWith("AUTH_MAIL_FAILED"))).toHaveLength(requests.length);
    expect(logged.join("\n")).not.toContain(email);
  });
});
