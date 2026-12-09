// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ user: null as { id: string; role: string } | null }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => session.user }));

const owner = { id: "activity-owner", role: "owner" };
const admin = { id: "activity-admin", role: "admin" };

beforeAll(async () => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  const { serverDatabase } = await import("@/lib/db/server");
  const { getDatabase } = await import("@/lib/db/client");
  const { user } = await import("@/lib/db/schema");
  const { recordActivity } = await import("@/lib/activity/activity-log");
  await serverDatabase();
  const db = (await getDatabase()).db;
  await db.insert(user).values([owner, admin].map((entry) => ({ ...entry, role: entry.role as "admin" | "owner", name: entry.id, email: `${entry.id}@example.test`, emailVerified: true })));
  // A minute apart, so the order does not depend on both landing in different milliseconds.
  const signedInAt = new Date(Date.now() - 60_000);
  await recordActivity(db, { action: "auth.sign-in", actorId: admin.id, details: { browser: "Firefox", os: "Linux" } }, signedInAt);
  await recordActivity(db, { action: "user.deactivate", actorId: owner.id, target: { type: "user", id: admin.id } });
});

const list = async (query = "") => (await import("@/app/api/admin/activity/route")).GET(new Request(`http://localhost/api/admin/activity${query}`));

describe("the activity log over HTTP", () => {
  it("is for the owner only", async () => {
    session.user = null;
    expect((await list()).status).toBe(401);
    session.user = admin;
    expect((await list()).status).toBe(403);
  });

  it("lists entries, filtered by category, account and time", async () => {
    session.user = owner;
    const all = (await (await list()).json()) as { items: Array<{ action: string; actor: { name: string } }> };
    expect(all.items.map((entry) => entry.action)).toEqual(["user.deactivate", "auth.sign-in"]);
    const security = (await (await list("?category=security")).json()) as { items: unknown[] };
    expect(security.items).toHaveLength(1);
    const byAdmin = (await (await list(`?actor=${admin.id}`)).json()) as { items: Array<{ action: string }> };
    expect(byAdmin.items.map((entry) => entry.action)).toEqual(["auth.sign-in"]);
    const older = (await (await list(`?before=${encodeURIComponent(new Date(Date.now() - 60 * 60_000).toISOString())}`)).json()) as { items: unknown[] };
    expect(older.items).toEqual([]);
    expect((await list("?category=everything")).status).toBe(422);
    expect((await list("?before=yesterday")).status).toBe(422);
  });
});
