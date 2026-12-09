// T-015: the app's policy compared with the `@mi/auth` admin actions, and what `changeUser` takes from them.
import { AuthError, changeUserRole, setUserDisabled } from "@mi/auth";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activityLog } from "@/lib/db/activity-schema";
import * as authSchema from "@/lib/db/auth-schema";
import { ensureDatabase } from "@/lib/db/client";
import { session, user } from "@/lib/db/schema";
import { canChangeRole, canManageUser } from "@/lib/domain/policy";
import { findUserById } from "@/lib/repositories/users-repository";
import { changeUser } from "@/lib/users/user-admin";
import { createTestDatabase, type TestDatabaseHandle } from "../helpers/database";

const accounts = {
  owner: "owner",
  owner2: "owner",
  admin: "admin",
  admin2: "admin",
  user: "user",
  user2: "user",
} as const;
type Id = keyof typeof accounts;
const actor = (id: Id) => ({ id, role: accounts[id] });

let handle: TestDatabaseHandle;

beforeEach(async () => {
  handle = await createTestDatabase();
  await ensureDatabase(handle);
  await handle.db.insert(user).values(
    Object.entries(accounts).map(([id, role]) => ({ id, role, name: id, email: `${id}@example.test`, emailVerified: false })),
  );
});
afterEach(() => handle.close());

/** Whether the library lets the action through; each call starts from the seeded accounts. */
async function libraryAllows(action: () => Promise<void>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    if (error instanceof AuthError && error.code === "FORBIDDEN") return false;
    throw error;
  } finally {
    for (const [id, role] of Object.entries(accounts)) await handle.db.update(user).set({ role, disabledAt: null }).where(eq(user.id, id));
  }
}

const base = (by: Id, target: Id) => ({ db: handle.db, tables: authSchema, actor: actor(by), targetUserId: target });

describe("app policy compared with the library rules", () => {
  it.each<[string, Id, Id, boolean, boolean]>([
    // case, actor, target, app, library
    ["admin on self", "admin", "admin", false, false],
    ["admin on a peer admin", "admin", "admin2", false, false],
    ["admin on an owner", "admin", "owner", false, false],
    ["admin on a user", "admin", "user", true, true],
    ["owner on self", "owner", "owner", false, false],
    ["owner on another owner", "owner", "owner2", false, true],
    ["owner on an admin", "owner", "admin", true, true],
    ["owner on a user", "owner", "user", true, true],
    ["user on a user", "user", "user2", false, false],
  ])("active state, %s", async (_case, by, target, app, library) => {
    expect(canManageUser(actor(by), actor(target))).toBe(app);
    expect(await libraryAllows(() => setUserDisabled({ ...base(by, target), disabled: true }))).toBe(library);
  });

  it.each<[string, Id, Id, "user" | "admin", boolean, boolean]>([
    // case, actor, target, new role, app, library
    ["admin demoting self", "admin", "admin", "user", false, true],
    ["admin on a peer admin", "admin", "admin2", "user", false, false],
    ["admin on an owner", "admin", "owner", "user", false, false],
    ["admin promoting a user", "admin", "user", "admin", false, true],
    ["owner demoting self (another owner exists)", "owner", "owner", "admin", false, true],
    ["owner on another owner", "owner", "owner2", "admin", false, true],
    ["owner on an admin", "owner", "admin", "user", true, true],
    ["owner on a user", "owner", "user", "admin", true, true],
    ["user on a user", "user", "user2", "admin", false, false],
  ])("role, %s", async (_case, by, target, role, app, library) => {
    expect(canChangeRole(actor(by), actor(target))).toBe(app);
    expect(await libraryAllows(() => changeUserRole({ ...base(by, target), role }))).toBe(library);
  });

  it("deactivates differently: the library drops the sessions and moves the deactivation date", async () => {
    const since = new Date("2026-01-01T00:00:00.000Z");
    await handle.db.update(user).set({ disabledAt: since }).where(eq(user.id, "user"));
    await handle.db.insert(session).values({ id: "s1", token: "t1", userId: "user", expiresAt: new Date(Date.now() + 3_600_000) });

    await changeUser(handle.db, actor("owner"), "user", { active: false });
    expect(await handle.db.select().from(session)).toHaveLength(1);
    expect((await findUserById(handle.db, "user"))?.disabledAt).toEqual(since);

    await setUserDisabled({ ...base("owner", "user"), disabled: true });
    expect(await handle.db.select().from(session)).toHaveLength(0);
    expect((await findUserById(handle.db, "user"))?.disabledAt).not.toEqual(since);
  });
});

describe("role change through the library", () => {
  const entries = () => handle.db.select().from(activityLog);

  it("logs the change as before, also when the role stays the same", async () => {
    for (let round = 0; round < 2; round += 1) {
      expect(await changeUser(handle.db, actor("owner"), "user", { role: "admin" })).toEqual({ ok: true, change: { role: "admin" } });
    }
    expect((await findUserById(handle.db, "user"))?.role).toBe("admin");
    const logged = await entries();
    expect(logged.length).toBeGreaterThan(0);
    for (const entry of logged) {
      expect(entry).toMatchObject({ action: "user.role", actorId: "owner", targetId: "user", details: { role: "admin" } });
    }
  });

  it("refuses an actor who is no longer owner in the database, and logs nothing", async () => {
    await handle.db.update(user).set({ role: "user" }).where(eq(user.id, "owner"));
    expect(await changeUser(handle.db, actor("owner"), "user", { role: "admin" })).toEqual({ ok: false, error: "forbidden" });
    expect((await findUserById(handle.db, "user"))?.role).toBe("user");
    expect(await entries()).toEqual([]);
  });
});
