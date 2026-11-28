// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { createDatabase, ensureDatabase } from "@/lib/db/client";
import { assets, user } from "@/lib/db/schema";
import { LocalFsStorage } from "@/lib/storage/local-fs-storage";
import { AVATAR_MAX_BYTES, avatarPath, currentAvatarKey, removeAvatar, storeAvatar } from "@/lib/users/avatar";

/** A PNG header with the given size; the avatar check reads headers only. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

async function setup() {
  const handle = createDatabase("memory://");
  await ensureDatabase(handle);
  const db = handle.db;
  await db.insert(user).values({ id: "pia", name: "Pia", email: "pia@example.test", emailVerified: true });
  const storage = new LocalFsStorage(mkdtempSync(path.join(tmpdir(), "avatar-")), mkdtempSync(path.join(tmpdir(), "avatar-tmp-")));
  const removed = vi.spyOn(storage, "remove");
  return { db, storage, removed, cleanup: () => handle.client.close() };
}

const avatarRows = (env: Awaited<ReturnType<typeof setup>>) => env.db.select().from(assets).where(eq(assets.kind, "avatar"));
const imageOf = async (env: Awaited<ReturnType<typeof setup>>) => (await env.db.select({ image: user.image }).from(user).where(eq(user.id, "pia")))[0]!.image;

describe("account pictures", () => {
  it("are stored as an upload and shown from a path of the app", async () => {
    const env = await setup();
    const stored = await storeAvatar(env, "pia", png(256, 256));
    if (!stored.ok) throw new Error(stored.reason);
    const [row] = await avatarRows(env);
    expect(stored.image).toBe(avatarPath("pia", row!.id));
    expect(stored.image).toMatch(/^\/api\/users\/pia\/avatar\?v=/);
    expect(await imageOf(env)).toBe(stored.image);
    expect(await currentAvatarKey(env.db, "pia")).toBe(row!.storageKey);
    await env.cleanup();
  });

  it("replace the previous picture, whose file is removed", async () => {
    const env = await setup();
    const first = await storeAvatar(env, "pia", png(256, 256));
    const [firstRow] = await avatarRows(env);
    const second = await storeAvatar(env, "pia", png(200, 200));
    expect(second.ok && first.ok && second.image !== first.image).toBe(true);
    const rows = await avatarRows(env);
    expect(rows).toHaveLength(1);
    expect(env.removed).toHaveBeenCalledWith(firstRow!.storageKey);
    await env.cleanup();
  });

  it("refuse anything but a small square PNG or JPEG", async () => {
    const env = await setup();
    expect(await storeAvatar(env, "pia", png(256, 128))).toEqual({ ok: false, reason: "dimensions" });
    expect(await storeAvatar(env, "pia", png(2048, 2048))).toEqual({ ok: false, reason: "dimensions" });
    expect(await storeAvatar(env, "pia", new TextEncoder().encode("<svg/>"))).toEqual({ ok: false, reason: "unsupported-type" });
    expect(await storeAvatar(env, "pia", new Uint8Array(AVATAR_MAX_BYTES + 1))).toEqual({ ok: false, reason: "too-large" });
    expect(await avatarRows(env)).toEqual([]);
    expect(await imageOf(env)).toBeNull();
    await env.cleanup();
  });

  it("count against the account's storage", async () => {
    const env = await setup();
    await env.db.insert(assets).values({ id: "big", ownerId: "pia", kind: "sample", mime: "audio/mpeg", byteSize: 50 * 1024 * 1024, sha256: "x", storageKey: "11111111-1111-4111-8111-111111111111.mp3" });
    expect(await storeAvatar(env, "pia", png(256, 256))).toEqual({ ok: false, reason: "quota" });
    await env.cleanup();
  });

  it("can be removed, back to the default icon", async () => {
    const env = await setup();
    await storeAvatar(env, "pia", png(256, 256));
    const [row] = await avatarRows(env);
    await removeAvatar(env, "pia");
    expect(await imageOf(env)).toBeNull();
    expect(await avatarRows(env)).toEqual([]);
    expect(env.removed).toHaveBeenCalledWith(row!.storageKey);
    expect(await currentAvatarKey(env.db, "pia")).toBeNull();
    await env.cleanup();
  });

  it("are not shown for a deleted account", async () => {
    const env = await setup();
    await storeAvatar(env, "pia", png(256, 256));
    await env.db.update(user).set({ deletedAt: new Date() }).where(eq(user.id, "pia"));
    expect(await currentAvatarKey(env.db, "pia")).toBeNull();
    await env.cleanup();
  });
});
