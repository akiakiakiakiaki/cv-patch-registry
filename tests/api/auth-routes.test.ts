// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setUpInstance } from "../helpers/set-up-instance";

const state = vi.hoisted(() => ({ deferred: [] as Array<() => Promise<unknown>>, handled: 0 }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => void state.deferred.push(task),
}));
vi.mock("@mi/next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mi/next")>();
  return {
    ...actual,
    authRouteHandlers: (auth: Parameters<typeof actual.authRouteHandlers>[0]) => {
      state.handled += 1;
      return actual.authRouteHandlers(auth);
    },
  };
});

const PASSWORD = "correct-horse-battery";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0";
let client = 0;

type Route = typeof import("@/app/api/auth/[...all]/route");
let route: Route;

/** Every request comes from its own address, so the rate limits do not get in the way. */
function post(path: string, body: unknown, cookie?: string, userAgent = FIREFOX): Promise<Response> {
  client += 1;
  return route.POST(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-real-ip": `10.0.0.${client}`, "user-agent": userAgent, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
}

async function sessionOf(cookie: string): Promise<unknown> {
  const response = await route.GET(new Request("http://localhost:3000/api/auth/get-session", { headers: { cookie } }));
  return response.json();
}

/** Runs what the requests left for after the response and returns it with all mails sent while running `act`. */
async function collectMails(act: () => Promise<unknown> = async () => undefined) {
  const { ConsoleMailProvider } = await import("@mi/mail");
  const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockResolvedValue(undefined);
  await act();
  await Promise.all(state.deferred.splice(0).map((task) => task()));
  const mails = send.mock.calls.map(([mail]) => mail);
  send.mockRestore();
  return mails;
}

/** Sends what the requests left for after the response and returns the recipients. */
async function deliverMails(): Promise<string[]> {
  return (await collectMails()).map((mail) => mail.to.email);
}

const cookieOf = (response: Response) => response.headers.get("set-cookie")!.split(";")[0]!;

async function database() {
  const { getDatabase } = await import("@/lib/db/client");
  return (await getDatabase()).db;
}

async function accountOf(email: string) {
  const { user } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const [account] = await (await database()).select().from(user).where(eq(user.email, email));
  return account!;
}

async function setAccount(email: string, values: { role?: "owner"; showNameOnPublicPatches?: boolean }) {
  const { user } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  await (await database()).update(user).set(values).where(eq(user.email, email));
}

/** The activity entries of one account (null: of unknown ones), oldest first. */
async function activityOf(actorId: string | null) {
  const { activityLog } = await import("@/lib/db/schema");
  const { eq, isNull } = await import("drizzle-orm");
  return (await database())
    .select()
    .from(activityLog)
    .where(actorId ? eq(activityLog.actorId, actorId) : isNull(activityLog.actorId))
    .orderBy(activityLog.startedAt);
}

const actionsOf = async (actorId: string) => (await activityOf(actorId)).map((entry) => entry.action);

/** Asks for a reset link and returns its token. */
async function resetToken(email: string): Promise<string> {
  const [mail] = await collectMails(() => post("/request-password-reset", { email, redirectTo: "/reset-password" }));
  const link = new URL(mail!.text.match(/https?:\/\/\S+/)![0]);
  return link.pathname.split("/").pop()!;
}

async function start(requireVerification: boolean) {
  vi.stubEnv("AUTH_REQUIRE_EMAIL_VERIFICATION", String(requireVerification));
  vi.resetModules();
  const { ensureDatabase, getDatabase } = await import("@/lib/db/client");
  await ensureDatabase();
  await setUpInstance((await getDatabase()).db);
  route = await import("@/app/api/auth/[...all]/route");
}

async function disable(email: string) {
  const { getDatabase } = await import("@/lib/db/client");
  const { user } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  await (await getDatabase()).db.update(user).set({ disabledAt: new Date(), emailVerified: true }).where(eq(user.email, email));
}

beforeAll(() => {
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DB_PGLITE_DIR", "memory://");
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-that-is-long-enough-for-better-auth-0123456789");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("HTTP_CLIENT_IP_HEADER", "x-real-ip");
});

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("auth routes with e-mail verification", () => {
  // The database handle lives on globalThis, so both blocks share it; each uses its own addresses and names.
  beforeAll(() => start(true));

  it("answers a new and a registered address alike", async () => {
    const before = state.handled;
    const body = { name: "Vera", email: "vera@example.test", password: PASSWORD };
    const first = await post("/sign-up/email", body);
    expect(await deliverMails()).toEqual([body.email]);
    const second = await post("/sign-up/email", { ...body, name: "Somebody Else" });
    expect(await deliverMails()).toEqual([body.email]);
    for (const response of [first, second]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "verification-sent" });
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    // The route is built from the library's handlers.
    expect(state.handled).toBeGreaterThan(before);
  });

  it("records the sign-up, and the sign-in only once the verification link is used", async () => {
    const email = "link@example.test";
    const mails = await collectMails(() => post("/sign-up/email", { name: "Link", email, password: PASSWORD }));
    const { id } = await accountOf(email);
    expect(await actionsOf(id)).toEqual(["auth.sign-up"]);
    const link = mails[0]!.text.match(/https?:\/\/\S+/)![0];
    const verified = await route.GET(new Request(link, { headers: { "user-agent": FIREFOX } }));
    expect(verified.headers.get("set-cookie")).toContain("better-auth.session_token=");
    expect(await actionsOf(id)).toEqual(["auth.sign-up", "auth.sign-in"]);
    expect((await activityOf(id))[1]!.details).toEqual({ browser: "Firefox", os: "Linux" });
  });

  it("refuses a taken display name at sign-up", async () => {
    const response = await post("/sign-up/email", { name: " instance owner ", email: "copy-verified@example.test", password: PASSWORD });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "NAME_TAKEN" });
  });

  it("refuses a deactivated account", async () => {
    const email = "off-verified@example.test";
    await post("/sign-up/email", { name: "Off Verified", email, password: PASSWORD });
    await disable(email);
    const response = await post("/sign-in/email", { email, password: PASSWORD });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "ACCOUNT_DISABLED" });
  });
});

describe("auth routes without e-mail verification", () => {
  beforeAll(() => start(false));

  it("signs a new account in at once and refuses a registered address", async () => {
    const body = { name: "Pablo", email: "pablo@example.test", password: PASSWORD };
    const first = await post("/sign-up/email", body);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ user: { email: body.email, role: "user" }, token: expect.any(String) });
    expect(first.headers.get("set-cookie")).toContain("better-auth.session_token=");
    expect((await post("/sign-up/email", { ...body, name: "Pablo Again" })).status).toBe(422);
    expect(await deliverMails()).toEqual([]);
  });

  it("signs out and ends the session", async () => {
    const signedUp = await post("/sign-up/email", { name: "Leaver", email: "leaver@example.test", password: PASSWORD });
    const cookie = signedUp.headers.get("set-cookie")!.split(";")[0]!;
    expect(await sessionOf(cookie)).toMatchObject({ user: { email: "leaver@example.test" } });
    expect((await post("/sign-out", {}, cookie)).status).toBe(200);
    expect(await sessionOf(cookie)).toBeNull();
  });

  it("refuses a deactivated account", async () => {
    const email = "off-plain@example.test";
    await post("/sign-up/email", { name: "Off Plain", email, password: PASSWORD });
    await disable(email);
    const response = await post("/sign-in/email", { email, password: PASSWORD });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "ACCOUNT_DISABLED" });
  });

  it("refuses a taken display name at sign-up and in the profile, and a picture in the profile", async () => {
    const taken = await post("/sign-up/email", { name: "INSTANCE OWNER", email: "copy@example.test", password: PASSWORD });
    expect(taken.status).toBe(400);
    expect(await taken.json()).toMatchObject({ code: "NAME_TAKEN" });

    const email = "namer@example.test";
    const cookie = cookieOf(await post("/sign-up/email", { name: "Namer", email, password: PASSWORD }));
    const renamed = await post("/update-user", { name: "Instance Owner" }, cookie);
    expect(renamed.status).toBe(400);
    expect(await renamed.json()).toMatchObject({ code: "NAME_TAKEN" });
    for (const image of ["https://evil.example/me.png", null]) {
      const picture = await post("/update-user", { image }, cookie);
      expect(picture.status).toBe(400);
      expect(await picture.json()).toMatchObject({ message: "Change the picture through /api/account/avatar" });
    }
    const { id } = await accountOf(email);
    expect(await actionsOf(id)).not.toContain("account.profile");

    // The own name in other letters is not taken; the change is recorded.
    expect((await post("/update-user", { name: "NAMER" }, cookie)).status).toBe(200);
    expect((await activityOf(id)).at(-1)).toMatchObject({ action: "account.profile", details: { name: "changed" } });
  });

  it("answers an update-user body that is no object with a client error", async () => {
    const cookie = cookieOf(await post("/sign-up/email", { name: "Odd Body", email: "odd-body@example.test", password: PASSWORD }));
    for (const body of ["image", 7, null]) {
      for (const session of [undefined, cookie]) {
        const { status } = await post("/update-user", body, session);
        expect(status, `${JSON.stringify(body)}, ${session ? "signed in" : "anonymous"}`).toBeGreaterThanOrEqual(400);
        expect(status).toBeLessThan(500);
      }
    }
  });

  it("answers a reset token that is no non-empty string with a client error", async () => {
    for (const token of [{ toString: 1 }, ["a"], 7, ""]) {
      const { status } = await post("/reset-password", { token, newPassword: "reset-password-2" });
      expect(status, JSON.stringify(token)).toBe(400);
    }
  });

  it("puts role, lock and privacy setting on the session; update-user cannot write the setting", async () => {
    const email = "private@example.test";
    const cookie = cookieOf(await post("/sign-up/email", { name: "Private", email, password: PASSWORD }));
    expect(await sessionOf(cookie)).toMatchObject({ user: { role: "user", disabledAt: null, showNameOnPublicPatches: true } });
    for (const saved of [true, false]) {
      await setAccount(email, { showNameOnPublicPatches: saved });
      await post("/update-user", { showNameOnPublicPatches: !saved }, cookie);
      expect((await accountOf(email)).showNameOnPublicPatches).toBe(saved);
    }
    const signedIn = await post("/sign-in/email", { email, password: PASSWORD });
    expect(await sessionOf(cookieOf(signedIn))).toMatchObject({ user: { showNameOnPublicPatches: false } });
  });

  it("records sign-up, its sign-in, failed sign-ins, sign-in and sign-out", async () => {
    const email = "logged@example.test";
    const cookie = cookieOf(await post("/sign-up/email", { name: "Logged", email, password: PASSWORD }));
    const { id } = await accountOf(email);
    expect(await actionsOf(id)).toEqual(["auth.sign-up", "auth.sign-in"]);

    const unknownBefore = (await activityOf(null)).reduce((sum, entry) => sum + entry.count, 0);
    expect((await post("/sign-in/email", { email: "LOGGED@example.test", password: "wrong-password" })).status).toBe(401);
    expect((await post("/sign-in/email", { email: "nobody@example.test", password: "wrong-password" })).status).toBe(401);
    expect((await activityOf(null)).reduce((sum, entry) => sum + entry.count, 0)).toBe(unknownBefore + 1);

    expect((await post("/sign-in/email", { email, password: PASSWORD })).status).toBe(200);
    expect((await post("/sign-out", {}, cookie)).status).toBe(200);
    expect(await actionsOf(id)).toEqual(["auth.sign-up", "auth.sign-in", "auth.sign-in-failed", "auth.sign-in", "auth.sign-out"]);
    expect(JSON.stringify(await activityOf(id))).not.toContain("example.test");
  });

  it("records a password change once, not the session it starts, and tells owners about an owner's", async () => {
    const email = "changer@example.test";
    const cookie = cookieOf(await post("/sign-up/email", { name: "Changer", email, password: PASSWORD }));
    await setAccount(email, { role: "owner" });
    const { id } = await accountOf(email);
    let response: Response | undefined;
    const mails = await collectMails(async () => {
      response = await post("/change-password", { currentPassword: PASSWORD, newPassword: "changed-password-2", revokeOtherSessions: true }, cookie);
    });
    expect(response!.status).toBe(200);
    expect(response!.headers.get("set-cookie")).toContain("better-auth.session_token=");
    expect(await actionsOf(id)).toEqual(["auth.sign-up", "auth.sign-in", "auth.password-change"]);
    expect(mails.map((mail) => mail.subject)).toContain("Owner password changed");
  });

  it("records an owner's password reset and tells owners", async () => {
    const email = "resetter@example.test";
    await post("/sign-up/email", { name: "Resetter", email, password: PASSWORD });
    await setAccount(email, { role: "owner" });
    const { id } = await accountOf(email);
    const token = await resetToken(email);
    const mails = await collectMails(() => post("/reset-password", { token, newPassword: "reset-password-2" }));
    expect(await actionsOf(id)).toEqual(["auth.sign-up", "auth.sign-in", "auth.password-reset"]);
    expect(mails.map((mail) => mail.subject)).toContain("Owner password reset");
    // A used token records nothing.
    expect((await post("/reset-password", { token, newPassword: "reset-password-3" })).status).toBe(400);
    expect(await actionsOf(id)).toHaveLength(3);
  });

  it("tells owners about an owner signing in on a new device", async () => {
    const email = "traveller@example.test";
    await post("/sign-up/email", { name: "Traveller", email, password: PASSWORD });
    await setAccount(email, { role: "owner" });
    const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    const mails = await collectMails(() => post("/sign-in/email", { email, password: PASSWORD }, undefined, safari));
    expect(mails.map((mail) => mail.subject)).toContain("Owner account signed in on a new device");
  });
});
