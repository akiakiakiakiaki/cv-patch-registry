// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { displayNameProblem, NAME_TAKEN, profileChangeProblem } from "@/lib/users/profile-rules";

const session = vi.hoisted(() => ({ user: null as { id: string; role: string } | null }));
const storageRoot = vi.hoisted(() => ({ dir: "" }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => session.user }));
vi.mock("@/lib/storage", async () => {
  const { AppLocalStorage } = await import("@/lib/storage/app-local-storage");
  const getStorage = () => new AppLocalStorage({ dir: storageRoot.dir });
  return { getStorage, storagePublicUrl: (key: string) => `/assets/uploads/${key}` };
});

const pia = { id: "avatar-pia", role: "user" };

function png(size: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, size);
  view.setUint32(20, size);
  return bytes;
}

beforeAll(async () => {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = "memory://";
  storageRoot.dir = mkdtempSync(path.join(tmpdir(), "avatar-routes-"));
  const { serverDatabase } = await import("@/lib/db/server");
  const { getDatabase } = await import("@/lib/db/client");
  const { user } = await import("@/lib/db/schema");
  await serverDatabase();
  await (await getDatabase()).db.insert(user).values({ ...pia, role: "user", name: "Pia", email: "pia@example.test", emailVerified: true });
});

const ownRoute = () => import("@/app/api/account/avatar/route");
const publicRoute = () => import("@/app/api/users/[id]/avatar/route");
const upload = (body: Uint8Array, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/account/avatar", { method: "POST", headers, body: body as BodyInit });
const show = async (id: string) =>
  (await publicRoute()).GET(new Request(`http://localhost/api/users/${id}/avatar?v=1`), { params: Promise.resolve({ id }) });

describe("account pictures over HTTP", () => {
  it("are changed by the signed-in account only, from this site", async () => {
    session.user = null;
    expect((await (await ownRoute()).POST(upload(png(256)))).status).toBe(401);
    session.user = pia;
    expect((await (await ownRoute()).POST(upload(png(256), { origin: "https://evil.example" }))).status).toBe(403);
    expect((await (await ownRoute()).POST(upload(png(100).slice(0, 10)))).status).toBe(422);
  });

  it("are uploaded, shown to everyone through a redirect, and removed", async () => {
    session.user = pia;
    const saved = await (await ownRoute()).POST(upload(png(256)));
    expect(saved.status).toBe(201);
    const { image } = (await saved.json()) as { image: string };
    expect(image).toMatch(/^\/api\/users\/avatar-pia\/avatar\?v=/);

    session.user = null;
    const shown = await show("avatar-pia");
    expect(shown.status).toBe(302);
    expect(shown.headers.get("location")).toMatch(/^http:\/\/localhost\/assets\/uploads\/[0-9a-f-]+\.png$/);
    expect(shown.headers.get("cache-control")).toBe("public, max-age=86400");
    expect((await show("nobody")).status).toBe(404);

    session.user = pia;
    expect((await (await ownRoute()).DELETE(new Request("http://localhost/api/account/avatar", { method: "DELETE" }))).status).toBe(204);
    expect((await show("avatar-pia")).status).toBe(404);
  });
});

describe("checking a display name while typing", () => {
  const check = async (name: string) =>
    (await (await import("@/app/api/account/name-available/route")).GET(new Request(`http://localhost/api/account/name-available?name=${encodeURIComponent(name)}`))).json();

  it("finds names in use regardless of case and outer spaces, but not the own one or deleted accounts", async () => {
    session.user = null;
    expect(await check("Pia")).toEqual({ available: false });
    expect(await check("  pIA ")).toEqual({ available: false });
    expect(await check("Pia2")).toEqual({ available: true });
    expect(await check("   ")).toEqual({ available: false, reason: "invalid" });
    expect(await check("Pi\u200Ba")).toEqual({ available: false, reason: "invalid" });
    expect(await check("x".repeat(80))).toEqual({ available: true });
    expect(await check("\u{1F3B9}".repeat(41))).toEqual({ available: false, reason: "invalid" });
    session.user = pia;
    expect(await check("pia")).toEqual({ available: true });

    const { getDatabase } = await import("@/lib/db/client");
    const { user } = await import("@/lib/db/schema");
    await (await getDatabase()).db.insert(user).values({ id: "gone", name: "Gone", email: "gone@deleted.invalid", emailVerified: false, deletedAt: new Date() });
    expect(await check("Gone")).toEqual({ available: true });
  });
});

describe("privacy settings and the own data over HTTP", () => {
  it("change whether the name shows next to public patches", async () => {
    const route = await import("@/app/api/account/privacy/route");
    const patch = (body: unknown) => route.PATCH(new Request("http://localhost/api/account/privacy", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    session.user = null;
    expect((await patch({ showNameOnPublicPatches: false })).status).toBe(401);
    session.user = pia;
    expect((await patch({ showNameOnPublicPatches: "no" })).status).toBe(422);
    expect((await patch({ showNameOnPublicPatches: false, role: "owner" })).status).toBe(422);
    expect(await (await patch({ showNameOnPublicPatches: false })).json()).toEqual({ showNameOnPublicPatches: false });
    const { findUserById } = await import("@/lib/repositories/users-repository");
    const { getDatabase } = await import("@/lib/db/client");
    expect(await findUserById((await getDatabase()).db, pia.id)).toMatchObject({ showNameOnPublicPatches: false, role: "user" });
  });

  it("download everything stored about the own account as a ZIP", async () => {
    const { strFromU8, unzipSync } = await import("fflate");
    const route = await import("@/app/api/account/data-export/route");
    session.user = null;
    expect((await route.GET()).status).toBe(401);
    session.user = pia;
    const response = await route.GET();
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="cv-patch-registry-\d{4}-\d{2}-\d{2}\.zip"$/);
    const entries = unzipSync(new Uint8Array(await response.arrayBuffer()));
    const data = JSON.parse(strFromU8(Object.values(entries)[0]!)) as { format: string; user: { id: string; showNameOnPublicPatches: boolean } };
    expect(data.format).toBe("cv-patch-registry-user-data");
    expect(data.user.id).toBe(pia.id);
  });
});

describe("profile changes through Better Auth", () => {
  it("allow a display name, but never a picture link", () => {
    expect(profileChangeProblem({ name: "Pia" })).toBeNull();
    expect(profileChangeProblem({ name: "  " })).toBe("Invalid name");
    expect(profileChangeProblem({ name: "x".repeat(81) })).toBe("Invalid name");
    expect(profileChangeProblem({ image: "https://tracker.example/pixel.gif" })).not.toBeNull();
    expect(profileChangeProblem({ name: "Pia", image: null })).not.toBeNull();
    expect(profileChangeProblem({ name: "Pi\u200Ba" })).toBe("Invalid name");
    expect(NAME_TAKEN).toBe("NAME_TAKEN");
  });

  it("keep the app's name limit, counted in UTF-16 units, on top of the library rules", () => {
    expect(displayNameProblem("x".repeat(80))).toBeNull();
    expect(displayNameProblem(`  ${"x".repeat(80)}  `)).toBeNull();
    expect(displayNameProblem("\u{1F3B9}".repeat(40))).toBeNull();
    expect(displayNameProblem("\u{1F3B9}".repeat(41))).toBe("Invalid name");
    expect(profileChangeProblem({ name: "x".repeat(80) })).toBeNull();
    expect(profileChangeProblem({ name: "\u{1F3B9}".repeat(41) })).toBe("Invalid name");
  });
});
