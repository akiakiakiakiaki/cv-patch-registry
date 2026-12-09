// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ set: () => undefined, get: () => undefined }) }));
// The starter pack's panel goes to a temporary folder, not public/assets/uploads.
vi.mock("@/lib/storage", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { AppLocalStorage } = await import("@/lib/storage/app-local-storage");
  const storage = new AppLocalStorage({ dir: mkdtempSync(path.join(tmpdir(), "setup-up-")) });
  return { getStorage: () => storage };
});

const TOKEN = "s3tup-token-with-enough-random-characters-0123456789";
const OWNER = { name: "Olga Owner", email: "olga@example.test", password: "olga-password-1" };

beforeAll(async () => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-for-better-auth-0123456789";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  vi.stubEnv("SETUP_TOKEN", TOKEN);
  const { serverDatabase } = await import("@/lib/db/server");
  await serverDatabase();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

const post = (path: string, body: unknown, client = "10.1.0.1") =>
  new Request(`http://localhost:3000${path}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": client }, body: JSON.stringify(body) });

describe("first-run setup over HTTP", () => {
  // Must stay before the owner is created.
  it("closes registration until the owner exists", async () => {
    const authRoute = await import("@/app/api/auth/[...all]/route");
    const response = await authRoute.POST(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Early", email: "early@example.test", password: "early-password-1" }),
      }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "SETUP_REQUIRED" });
  });

  it("creates the owner once, and registration stays open afterwards", async () => {
    const { getAuth } = await import("@/lib/auth");

    const tokenRoute = await import("@/app/api/setup/token/route");
    expect((await tokenRoute.POST(post("/api/setup/token", { token: "wrong" }))).status).toBe(403);
    expect((await tokenRoute.POST(post("/api/setup/token", { token: TOKEN }))).status).toBe(200);

    const setupRoute = await import("@/app/api/setup/route");
    expect((await setupRoute.POST(post("/api/setup", { ...OWNER, token: "wrong" }))).status).toBe(403);
    expect((await setupRoute.POST(post("/api/setup", { ...OWNER, password: "short", token: TOKEN }))).status).toBe(422);
    const created = await setupRoute.POST(post("/api/setup", { ...OWNER, token: TOKEN, starterPack: true }));
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ ok: true, starterPack: "installed" });
    const { findSynthBySlug } = await import("@/lib/repositories/synths-repository");

    // A real account: owner, verified, and the password signs in.
    const { getDatabase } = await import("@/lib/db/client");
    const { user } = await import("@/lib/db/schema");
    const accounts = await (await getDatabase()).db.select().from(user);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ name: "Olga Owner", email: OWNER.email, role: "owner", emailVerified: true });
    const signedIn = await (await getAuth()).api.signInEmail({ body: { email: OWNER.email, password: OWNER.password } });
    expect(signedIn.user.id).toBe(accounts[0]!.id);
    const { activityLog } = await import("@/lib/db/schema");
    const recorded = await (await getDatabase()).db.select().from(activityLog);
    const ownerActions = recorded.filter((entry) => entry.actorId === accounts[0]!.id).map((entry) => entry.action);
    expect(ownerActions).toEqual(expect.arrayContaining(["auth.sign-up", "auth.setup", "auth.sign-in"]));
    expect((await findSynthBySlug((await getDatabase()).db, "behringer-proton-v2"))?.ownerId).toBe(accounts[0]!.id);

    // Closed for good: both steps answer 404, and registration is open.
    expect((await tokenRoute.POST(post("/api/setup/token", { token: TOKEN }))).status).toBe(404);
    expect((await setupRoute.POST(post("/api/setup", { ...OWNER, email: "second@example.test", token: TOKEN }))).status).toBe(404);
    await (await getAuth()).api.signUpEmail({ body: { name: "Later", email: "later@example.test", password: "later-password-1" } });
  });

  it("refuses requests from other sites", async () => {
    const tokenRoute = await import("@/app/api/setup/token/route");
    const foreign = new Request("http://localhost:3000/api/setup/token", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ token: TOKEN }) });
    expect((await tokenRoute.POST(foreign)).status).toBe(403);
  });
});
