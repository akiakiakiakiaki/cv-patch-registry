// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MailContent } from "@/lib/mail/mail-templates";

const session = vi.hoisted(() => ({ user: null as { id: string; role: string; name: string; email: string } | null }));
const storageRoot = vi.hoisted(() => ({ dir: "" }));
const sent = vi.hoisted(() => [] as Array<{ to: string; content: MailContent }>);
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => session.user }));
vi.mock("@/lib/mail/mailer", () => ({
  getMailer: () => ({ send: async (to: { email: string }, content: MailContent) => void sent.push({ to: to.email, content }) }),
}));
vi.mock("@/lib/storage", async () => {
  const { AppLocalStorage } = await import("@/lib/storage/app-local-storage");
  const getStorage = () => new AppLocalStorage({ dir: storageRoot.dir });
  return { getStorage, storagePublicUrl: (key: string) => `/assets/uploads/${key}` };
});

const person = (id: string, role: string) => ({ id, role, name: id, email: `${id}@example.test` });
const owner = person("backup-owner", "owner");
const admin = person("backup-admin", "admin");
const member = person("backup-member", "user");
const PASSWORD = "owner-password-1";
const KEY = "0f1e2d3c-4b5a-4968-8778-6a5b4c3d2e1f.png";

beforeAll(async () => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  storageRoot.dir = mkdtempSync(path.join(tmpdir(), "backup-routes-"));
  const { serverDatabase } = await import("@/lib/db/server");
  const { getDatabase } = await import("@/lib/db/client");
  const { account, user } = await import("@/lib/db/schema");
  const { hashPassword } = await import("better-auth/crypto");
  await serverDatabase();
  const db = (await getDatabase()).db;
  await db.insert(user).values([owner, admin, member].map((entry) => ({ ...entry, emailVerified: true, role: entry.role as "user" | "admin" | "owner" })));
  await db.insert(account).values({ id: "owner-credential", accountId: owner.id, providerId: "credential", userId: owner.id, password: await hashPassword(PASSWORD) });
});

beforeEach(() => {
  sent.length = 0;
});

const unlockRoute = () => import("@/app/api/account/confirm-password/route");
const exportRoute = () => import("@/app/api/admin/backup/route");
const restoreRoute = () => import("@/app/api/admin/backup/restore/route");
const targetsRoute = () => import("@/app/api/admin/backup/upload-targets/route");
const fileRoute = () => import("@/app/api/admin/backup/files/[key]/route");
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = (headers: Record<string, string> = {}) => new Request("http://localhost/api/admin/backup", { headers });

/** Signs in as the owner and checks the password: the header every other backup call needs. */
async function unlocked(): Promise<Record<string, string>> {
  session.user = owner;
  const response = await (await unlockRoute()).POST(post("http://localhost/x", { password: PASSWORD }));
  const { grant } = (await response.json()) as { grant: string };
  return { "x-password-grant": grant };
}

type Exported = { manifest: { migrations: number; createdAt: string }; tables: Record<string, unknown[]>; fileUrls: Record<string, string> };

describe("backup routes", () => {
  it("are for the owner only, not for admins", async () => {
    const grant = await unlocked();
    for (const [user, status] of [[null, 401], [member, 403], [admin, 403]] as const) {
      session.user = user;
      // Admins may check their password too (role changes, deleting accounts); this one has none, so it is refused.
      expect((await (await unlockRoute()).POST(post("http://localhost/x", { password: PASSWORD }))).status).toBe(status);
      expect((await (await exportRoute()).GET(get(grant))).status).toBe(status);
      expect((await (await restoreRoute()).POST(post("http://localhost/x", {}, grant))).status).toBe(status);
      expect((await (await targetsRoute()).POST(post("http://localhost/x", { keys: [KEY] }, grant))).status).toBe(status);
      const put = new Request("http://localhost/x", { method: "PUT", headers: grant, body: new Uint8Array([1]) });
      expect((await (await fileRoute()).PUT(put, { params: Promise.resolve({ key: KEY }) })).status).toBe(status);
    }
    expect(sent).toEqual([]);
  });

  it("need the owner's password again, not only the session", async () => {
    session.user = owner;
    const without = await (await exportRoute()).GET(get());
    expect(without.status).toBe(403);
    expect(await without.json()).toEqual({ error: "password-required" });
    expect((await (await exportRoute()).GET(get({ "x-password-grant": "9999999999999.forged" }))).status).toBe(403);
    expect((await (await restoreRoute()).POST(post("http://localhost/x", {}))).status).toBe(403);

    const wrong = await (await unlockRoute()).POST(post("http://localhost/x", { password: "guessing" }));
    expect(wrong.status).toBe(403);
    expect(await wrong.json()).toEqual({ error: "wrong-password" });
    expect((await (await unlockRoute()).POST(post("http://localhost/x", { password: PASSWORD }, { origin: "https://evil.example" }))).status).toBe(403);
    expect(sent).toEqual([]);
  });

  it("export the data with every file's URL, restore it, and tell every owner each time", async () => {
    const grant = await unlocked();
    const exported = (await (await (await exportRoute()).GET(get(grant))).json()) as Exported;
    expect(exported.tables.user).toHaveLength(3);
    expect(exported.fileUrls).toEqual({});
    expect(sent.map((mail) => [mail.to, mail.content.subject])).toEqual([[owner.email, "A backup was downloaded"]]);
    expect(sent[0]!.content.text).toContain(`${owner.name} (${owner.email}) downloaded a backup of all data`);

    sent.length = 0;
    const restored = await (await restoreRoute()).POST(post("http://localhost/x", { manifest: exported.manifest, tables: exported.tables }, grant));
    expect(await restored.json()).toEqual({ ok: true });
    expect(sent.map((mail) => [mail.to, mail.content.subject])).toEqual([[owner.email, "A backup was restored"]]);
    expect(sent[0]!.content.text).toContain(`restored the backup of ${exported.manifest.createdAt.slice(0, 16).replace("T", " ")}`);
  });

  it("refuse incomplete data, other sites and newer backups", async () => {
    const grant = await unlocked();
    const exported = (await (await (await exportRoute()).GET(get(grant))).json()) as Exported;
    sent.length = 0;
    expect((await (await restoreRoute()).POST(post("http://localhost/x", { manifest: exported.manifest, tables: { user: [] } }, grant))).status).toBe(422);
    expect((await (await restoreRoute()).POST(post("http://localhost/x", exported, { ...grant, origin: "https://evil.example" }))).status).toBe(403);
    const newer = await (await restoreRoute()).POST(post("http://localhost/x", { ...exported, manifest: { ...exported.manifest, migrations: exported.manifest.migrations + 1 } }, grant));
    expect(newer.status).toBe(409);
    expect(await newer.json()).toMatchObject({ error: "newer-backup" });
    expect(sent).toEqual([]);
  });

  it("lock backups after too many wrong passwords, and tell every owner once", async () => {
    session.user = owner;
    const { MAX_PASSWORD_FAILURES, clearPasswordFailures } = await import("@/lib/auth/password-attempts");
    const { getDatabase } = await import("@/lib/db/client");
    await clearPasswordFailures((await getDatabase()).db, owner.id);
    const attempt = async (password: string) => (await unlockRoute()).POST(post("http://localhost/x", { password }));

    for (let failure = 1; failure < MAX_PASSWORD_FAILURES; failure += 1) expect((await attempt("guessing")).status).toBe(403);
    expect(sent).toEqual([]);
    const locked = await attempt("guessing");
    expect(locked.status).toBe(429);
    expect(locked.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await locked.json()).toMatchObject({ error: "too-many-attempts", retryAt: expect.any(String) });
    expect(sent.map((mail) => [mail.to, mail.content.subject])).toEqual([[owner.email, "Protected actions locked after wrong passwords"]]);

    // While locked, even the right password is not checked, and nobody is mailed again.
    expect((await attempt(PASSWORD)).status).toBe(429);
    expect(sent).toHaveLength(1);

    await clearPasswordFailures((await getDatabase()).db, owner.id);
    expect((await attempt(PASSWORD)).status).toBe(200);
  });

  it("hand out upload targets that carry the grant within the app, and store local files under their key", async () => {
    const grant = await unlocked();
    const targets = await (await targetsRoute()).POST(post("http://localhost/x", { keys: [KEY] }, grant));
    expect(await targets.json()).toEqual({ targets: { [KEY]: { url: `/api/admin/backup/files/${KEY}`, method: "PUT", headers: grant } } });
    expect((await (await targetsRoute()).POST(post("http://localhost/x", { keys: ["../escape.png"] }, grant))).status).toBe(422);

    const put = new Request(`http://localhost/api/admin/backup/files/${KEY}`, { method: "PUT", headers: grant, body: new Uint8Array([7, 8]) });
    expect((await (await fileRoute()).PUT(put, { params: Promise.resolve({ key: KEY }) })).status).toBe(204);
    expect(readFileSync(path.join(storageRoot.dir, KEY))).toEqual(Buffer.from([7, 8]));
    const bad = new Request("http://localhost/x", { method: "PUT", headers: grant, body: new Uint8Array([1]) });
    expect((await (await fileRoute()).PUT(bad, { params: Promise.resolve({ key: "nope.exe" }) })).status).toBe(422);
    expect(existsSync(path.join(storageRoot.dir, "nope.exe"))).toBe(false);
  });
});
