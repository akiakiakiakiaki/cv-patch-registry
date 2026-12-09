// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { MAX_PASSWORD_FAILURES } from "@/lib/auth/password-attempts";
import { ensureDatabase, type Database } from "@/lib/db/client";
import { createTestDatabase } from "../helpers/database";
import { activityLog, user, verification } from "@/lib/db/schema";
import { setupStatus, setUpOwner, verifySetupToken, type CreateOwnerAccount } from "@/lib/setup/setup-service";

const TOKEN = "s3tup-token-with-enough-random-characters-0123456789";
const OWNER = { name: "Olga Owner", email: "Olga@Example.test ", password: "olga-password-1" };

async function setup() {
  const handle = await createTestDatabase();
  await ensureDatabase(handle);
  return { db: handle.db, cleanup: () => handle.close() };
}

/** Stands in for Better Auth: stores the account as the real one would (role owner, verified address). */
const fakeAccounts = (db: Database) =>
  vi.fn<CreateOwnerAccount>(async ({ name, email }) => {
    await db.insert(user).values({ id: "olga", name, email, emailVerified: true, role: "owner" });
    return { id: "olga" };
  });

describe("first-run setup", () => {
  it("is open only without accounts and with a long enough token", async () => {
    const { db, cleanup } = await setup();
    expect(await setupStatus(db, undefined)).toBe("missing-token");
    expect(await setupStatus(db, "")).toBe("missing-token");
    expect(await setupStatus(db, "too-short")).toBe("short-token");
    expect(await setupStatus(db, TOKEN)).toBe("open");
    await db.insert(user).values({ id: "someone", name: "Someone", email: "someone@example.test" });
    expect(await setupStatus(db, TOKEN)).toBe("closed");
    await cleanup();
  });

  it("locks a client out after too many wrong tokens, but not other clients", async () => {
    const { db, cleanup } = await setup();
    for (let attempt = 1; attempt < MAX_PASSWORD_FAILURES; attempt += 1) {
      expect(await verifySetupToken(db, { token: "wrong", client: "10.0.0.1" }, TOKEN)).toEqual({ ok: false, error: "wrong-token" });
    }
    expect(await verifySetupToken(db, { token: "wrong", client: "10.0.0.1" }, TOKEN)).toMatchObject({ ok: false, error: "locked" });
    // Locked: even the right token is refused unchecked.
    expect(await verifySetupToken(db, { token: TOKEN, client: "10.0.0.1" }, TOKEN)).toMatchObject({ ok: false, error: "locked" });
    expect(await verifySetupToken(db, { token: TOKEN, client: "10.0.0.2" }, TOKEN)).toEqual({ ok: true });
    await cleanup();
  });

  it("creates the owner once, records it, and is closed afterwards", async () => {
    const { db, cleanup } = await setup();
    const createAccount = fakeAccounts(db);
    expect(await setUpOwner({ db, createAccount }, { ...OWNER, token: "wrong", client: "c" }, TOKEN)).toEqual({ ok: false, error: "wrong-token" });
    expect(createAccount).not.toHaveBeenCalled();

    expect(await setUpOwner({ db, createAccount }, { ...OWNER, token: TOKEN, client: "c" }, TOKEN)).toEqual({ ok: true, userId: "olga" });
    expect(createAccount).toHaveBeenCalledWith({ name: "Olga Owner", email: "olga@example.test", password: "olga-password-1" });
    const [entry] = await db.select().from(activityLog).where(eq(activityLog.action, "auth.setup"));
    expect(entry?.actorId).toBe("olga");
    // The claim is gone again; the setup stays closed because an account exists.
    expect(await db.select().from(verification).where(eq(verification.id, "setup-claim"))).toEqual([]);
    expect(await setUpOwner({ db, createAccount }, { ...OWNER, token: TOKEN, client: "c" }, TOKEN)).toEqual({ ok: false, error: "closed" });
    expect(createAccount).toHaveBeenCalledTimes(1);
    await cleanup();
  });

  it("refuses a second setup while one is running, and a blank name", async () => {
    const { db, cleanup } = await setup();
    const createAccount = fakeAccounts(db);
    expect(await setUpOwner({ db, createAccount }, { ...OWNER, name: "  ", token: TOKEN, client: "c" }, TOKEN)).toEqual({ ok: false, error: "invalid-name" });
    const now = new Date();
    await db.insert(verification).values({ id: "setup-claim", identifier: "setup-claim", value: "", expiresAt: new Date(now.getTime() + 60_000) });
    expect(await setUpOwner({ db, createAccount }, { ...OWNER, token: TOKEN, client: "c" }, TOKEN, now)).toEqual({ ok: false, error: "busy" });
    // A claim left behind by a crash does not block the setup for ever.
    expect(await setUpOwner({ db, createAccount }, { ...OWNER, token: TOKEN, client: "c" }, TOKEN, new Date(now.getTime() + 10 * 60_000))).toMatchObject({ ok: true });
    await cleanup();
  });
});
