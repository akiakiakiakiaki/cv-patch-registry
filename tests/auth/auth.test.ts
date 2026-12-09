// @vitest-environment node

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setUpInstance } from "../helpers/set-up-instance";

let currentRequestHeaders = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => currentRequestHeaders,
}));
// Mails are deferred with after(), which needs a request scope; here they are sent at once.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => void task(),
}));

type AuthModule = typeof import("@/lib/auth");
type DbModule = typeof import("@/lib/db/client");

let authModule: AuthModule;
let dbModule: DbModule;
let counter = 0;

function uniqueEmail(tag: string): string {
  counter += 1;
  return `${tag}-${Date.now()}-${counter}@example.test`;
}

const PASSWORD = "correct-horse-battery";

async function loadAuth(requireVerification: boolean): Promise<AuthModule> {
  process.env.AUTH_REQUIRE_EMAIL_VERIFICATION = requireVerification ? "true" : "false";
  vi.resetModules();
  authModule = await import("@/lib/auth");
  dbModule = await import("@/lib/db/client");
  await dbModule.ensureDatabase();
  await setUpInstance((await dbModule.getDatabase()).db);
  return authModule;
}

beforeAll(() => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-for-better-auth-0123456789";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
});

beforeEach(() => {
  currentRequestHeaders = new Headers();
  vi.restoreAllMocks();
});

describe("Better Auth on PGlite (verification off)", () => {
  beforeAll(async () => {
    await loadAuth(false);
  });

  it("registers a user and signs in with the same credentials", async () => {
    const email = uniqueEmail("plain");
    await (await authModule.getAuth()).api.signUpEmail({ body: { name: "Plain", email, password: PASSWORD } });
    const result = await (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD } });
    expect(result.user.email).toBe(email);
  });

  it("rejects a wrong password", async () => {
    const email = uniqueEmail("wrong");
    await (await authModule.getAuth()).api.signUpEmail({ body: { name: "Wrong", email, password: PASSWORD } });
    await expect(
      (await authModule.getAuth()).api.signInEmail({ body: { email, password: "not-the-password" } }),
    ).rejects.toThrow();
  });

  it("rejects a password shorter than the minimum", async () => {
    await expect(
      (await authModule.getAuth()).api.signUpEmail({ body: { name: "Short", email: uniqueEmail("short"), password: "short" } }),
    ).rejects.toThrow();
  });

  it("keeps the name limit in UTF-16 units on sign-up and profile changes", async () => {
    const tooLong = "\u{1F3B9}".repeat(41);
    const longest = "x".repeat(80);
    const email = uniqueEmail("long-name");
    const refused = { body: { message: "Invalid name" } };
    await expect((await authModule.getAuth()).api.signUpEmail({ body: { name: tooLong, email, password: PASSWORD } })).rejects.toMatchObject(refused);
    await (await authModule.getAuth()).api.signUpEmail({ body: { name: longest, email, password: PASSWORD } });
    const response = await (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD }, asResponse: true });
    const headers = new Headers({ cookie: response.headers.get("set-cookie")!.split(";")[0]! });
    await expect((await authModule.getAuth()).api.updateUser({ body: { name: tooLong }, headers })).rejects.toMatchObject(refused);
    await expect((await authModule.getAuth()).api.updateUser({ body: { name: longest }, headers })).resolves.toMatchObject({ status: true });
  });

  it("returns no user without a session cookie", async () => {
    const { requireUser } = await import("@/lib/auth/session");
    await expect(requireUser()).resolves.toBeNull();
  });

  it("resolves the signed-in user from the session cookie", async () => {
    const { requireUser } = await import("@/lib/auth/session");
    const email = uniqueEmail("session");
    await (await authModule.getAuth()).api.signUpEmail({ body: { name: "Session", email, password: PASSWORD } });
    const response = await (await authModule.getAuth()).api.signInEmail({
      body: { email, password: PASSWORD },
      asResponse: true,
    });
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toBeTruthy();
    currentRequestHeaders = new Headers({ cookie: cookie!.split(";")[0]! });
    await expect(requireUser()).resolves.toMatchObject({ email });
  });
});

describe("deactivated accounts", () => {
  beforeAll(async () => {
    await loadAuth(false);
  });

  it("keep a session that only tells them why, and cannot sign in again until reactivated", async () => {
    const { requireUser } = await import("@/lib/auth/session");
    const { changeUser } = await import("@/lib/users/user-admin");
    const email = uniqueEmail("disabled");
    const signedUp = await (await authModule.getAuth()).api.signUpEmail({ body: { name: "Disabled", email, password: PASSWORD } });
    const response = await (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD }, asResponse: true });
    currentRequestHeaders = new Headers({ cookie: response.headers.get("set-cookie")!.split(";")[0]! });
    await expect(requireUser()).resolves.toMatchObject({ email });

    const db = (await dbModule.getDatabase()).db;
    const admin = { id: "admin-actor", role: "owner" };
    expect(await changeUser(db, admin, signedUp.user.id, { active: false })).toEqual({ ok: true, change: { active: false } });
    // The app's APIs refuse the session ...
    await expect(requireUser()).resolves.toBeNull();
    // ... while reading it shows why, so the app can say so.
    const current = await (await authModule.getAuth()).api.getSession({ headers: currentRequestHeaders });
    expect((current?.user as { disabledAt?: unknown } | undefined)?.disabledAt).toBeTruthy();
    // Better Auth's own endpoints refuse it too, except signing out.
    await expect((await authModule.getAuth()).api.updateUser({ body: { name: "Renamed" }, headers: currentRequestHeaders })).rejects.toMatchObject({ body: { code: "ACCOUNT_DISABLED" } });
    await expect((await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD } })).rejects.toMatchObject({ body: { code: "ACCOUNT_DISABLED" } });

    await changeUser(db, admin, signedUp.user.id, { active: true });
    await expect(requireUser()).resolves.toMatchObject({ email });
    const again = await (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD } });
    expect(again.user.email).toBe(email);
  });
});

describe("Better Auth on PGlite (verification on)", () => {
  it("sends a verification mail on sign-up and blocks sign-in until verified", async () => {
    await loadAuth(true);
    const { ConsoleMailProvider } = await import("@mi/mail");
    const sendSpy = vi.spyOn(ConsoleMailProvider.prototype, "send").mockResolvedValue(undefined);
    const email = uniqueEmail("verify");

    await (await authModule.getAuth()).api.signUpEmail({ body: { name: "Verify", email, password: PASSWORD } });
    await vi.waitFor(() => expect(sendSpy).toHaveBeenCalledTimes(1));
    const mail = sendSpy.mock.calls[0]![0];
    expect(mail.to.email).toBe(email);
    expect(mail.html).toContain("Confirm email address");

    await expect(
      (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD } }),
    ).rejects.toThrow();

    const link = mail.text.match(/https?:\/\/\S+/)?.[0];
    expect(link).toBeTruthy();
    const verifyResponse = await (await authModule.getAuth()).handler(new Request(link!));
    expect(verifyResponse.status).toBeLessThan(400);

    const result = await (await authModule.getAuth()).api.signInEmail({ body: { email, password: PASSWORD } });
    expect(result.user.emailVerified).toBe(true);
  });
});
