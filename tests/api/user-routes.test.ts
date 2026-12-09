// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ user: null as { id: string; role: string } | null }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => session.user }));
// The real role change, unless a test makes it fail: lock contention cannot be produced on a single connection.
const roleChange = vi.hoisted(() => ({ failure: null as "ADMIN_ACTION_BUSY" | null }));
vi.mock("@mi/auth", async (importOriginal) => {
  const library = await importOriginal<typeof import("@mi/auth")>();
  return {
    ...library,
    changeUserRole: async (input: Parameters<typeof library.changeUserRole>[0]) => {
      if (roleChange.failure) throw new library.AuthError(roleChange.failure);
      return library.changeUserRole(input);
    },
  };
});

const owner = { id: "route-owner", role: "owner" };
const admin = { id: "route-admin", role: "admin" };
const member = { id: "route-member", role: "user" };
const leaver = { id: "route-leaver", role: "user" };

beforeAll(async () => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  const { serverDatabase } = await import("@/lib/db/server");
  const { getDatabase } = await import("@/lib/db/client");
  const { user } = await import("@/lib/db/schema");
  await serverDatabase();
  await (await getDatabase()).db.insert(user).values(
    [owner, admin, member, leaver].map((account) => ({ ...account, role: account.role as "user" | "admin" | "owner", name: account.id, email: `${account.id}@example.test`, emailVerified: false })),
  );
});

const route = () => import("@/app/api/admin/users/[id]/route");
/** The header of a recent password check by the signed-in account (see password-grant). */
const grantFor = async (userId: string) => ({ "x-password-grant": (await import("@/lib/auth/password-grant")).issuePasswordGrant(userId).grant });
const patch = async (id: string, body: unknown, origin?: string, headers: Record<string, string> = {}) =>
  (await route()).PATCH(
    new Request(`http://localhost/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...headers },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

describe("user management over HTTP", () => {
  it("is for admins only", async () => {
    session.user = null;
    expect((await patch(member.id, { active: false })).status).toBe(401);
    session.user = member;
    expect((await patch(member.id, { active: false })).status).toBe(403);
  });

  it("accepts one change per request and never assigns the owner role", async () => {
    session.user = owner;
    expect((await patch(member.id, { active: false, emailVerified: true })).status).toBe(422);
    expect((await patch(member.id, { role: "owner" })).status).toBe(422);
    expect((await patch("nobody", { active: false })).status).toBe(404);
  });

  it("applies allowed changes and answers with them", async () => {
    session.user = admin;
    const response = await patch(member.id, { emailVerified: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ emailVerified: true });
    expect((await patch(member.id, { role: "admin" })).status).toBe(403);
    expect((await patch(owner.id, { active: false })).status).toBe(403);
  });

  it("changes a role only after a recent password check of the owner", async () => {
    session.user = owner;
    const without = await patch(member.id, { role: "admin" });
    expect(without.status).toBe(403);
    expect(await without.json()).toEqual({ error: "password-required" });
    // Another account's grant does not count.
    expect((await patch(member.id, { role: "admin" }, undefined, await grantFor(admin.id))).status).toBe(403);
    const changed = await patch(member.id, { role: "admin" }, undefined, await grantFor(owner.id));
    expect(await changed.json()).toEqual({ role: "admin" });
    await patch(member.id, { role: "user" }, undefined, await grantFor(owner.id));
  });

  it("refuses requests from other sites", async () => {
    session.user = owner;
    expect((await patch(member.id, { active: false }, "https://evil.example")).status).toBe(403);
  });

  it("answers a busy role change with a retryable error", async () => {
    session.user = owner;
    roleChange.failure = "ADMIN_ACTION_BUSY";
    const response = await patch(member.id, { role: "admin" }, undefined, await grantFor(owner.id));
    roleChange.failure = null;
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("1");
    expect(await response.json()).toEqual({ error: "busy" });
  });
});

describe("deleting accounts over HTTP", () => {
  const remove = async (id: string, origin?: string, grant = true) =>
    (await route()).DELETE(
      new Request(`http://localhost/api/admin/users/${id}`, {
        method: "DELETE",
        headers: { "accept-language": "de-DE,de;q=0.9", ...(origin ? { origin } : {}), ...(grant && session.user ? await grantFor(session.user.id) : {}) },
      }),
      { params: Promise.resolve({ id }) },
    );

  it("is for admins only, from this site, and only for deactivated accounts", async () => {
    session.user = null;
    expect((await remove(leaver.id)).status).toBe(401);
    session.user = member;
    expect((await remove(leaver.id)).status).toBe(403);
    session.user = admin;
    const without = await remove(leaver.id, undefined, false);
    expect(without.status).toBe(403);
    expect(await without.json()).toEqual({ error: "password-required" });
    expect((await remove(owner.id)).status).toBe(403);
    expect((await remove("nobody")).status).toBe(404);
    expect((await remove(leaver.id)).status).toBe(409);
    expect((await remove(leaver.id, "https://evil.example")).status).toBe(403);
  });

  it("answers 502 and keeps the account when the data mail fails, and deletes it once the mail is out", async () => {
    const { ConsoleMailProvider } = await import("@mi/mail");
    const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockRejectedValueOnce(new Error("down")).mockResolvedValue();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    session.user = admin;
    expect((await patch(leaver.id, { active: false })).status).toBe(200);
    const failed = await remove(leaver.id);
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "mail-failed" });

    expect((await remove(leaver.id)).status).toBe(204);
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ to: expect.objectContaining({ email: `${leaver.id}@example.test` }), subject: "Dein Konto wird gelöscht" }),
      expect.anything(),
    );
    expect((await remove(leaver.id)).status).toBe(404);
    vi.restoreAllMocks();
  });
});
