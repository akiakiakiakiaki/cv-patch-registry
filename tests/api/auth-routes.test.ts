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
let client = 0;

type Route = typeof import("@/app/api/auth/[...all]/route");
let route: Route;

/** Every request comes from its own address, so the rate limits do not get in the way. */
function post(path: string, body: unknown, cookie?: string): Promise<Response> {
  client += 1;
  return route.POST(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-real-ip": `10.0.0.${client}`, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
}

async function sessionOf(cookie: string): Promise<unknown> {
  const response = await route.GET(new Request("http://localhost:3000/api/auth/get-session", { headers: { cookie } }));
  return response.json();
}

/** Sends what the requests left for after the response and returns the recipients. */
async function deliverMails(): Promise<string[]> {
  const { ConsoleMailProvider } = await import("@mi/mail");
  const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockResolvedValue(undefined);
  await Promise.all(state.deferred.splice(0).map((task) => task()));
  const recipients = send.mock.calls.map(([mail]) => mail.to.email);
  send.mockRestore();
  return recipients;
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
    expect((await post("/sign-up/email", body)).status).toBe(422);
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
});
