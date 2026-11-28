import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { STORAGE_QUOTA_BYTES } from "@/lib/assets/asset-quota";
import { readRasterInfo } from "@/lib/assets/image-header";
import { AVATAR_SIZE } from "@/lib/users/avatar-size";
import type { Database } from "@/lib/db/client";
import { assets, user } from "@/lib/db/schema";
import { storedBytesForOwner } from "@/lib/repositories/samples-repository";
import type { StorageProvider } from "@/lib/storage/storage-provider";

/** A 256 px JPEG is far smaller; the limit only keeps out anything else. */
export const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_KIND = "avatar";
const MIME = { png: "image/png", jpg: "image/jpeg" } as const;

/**
 * Where an account's picture is shown from: a route of this app that redirects to the stored file. It is the same
 * for every storage provider and survives backups and restores into another instance; `v` changes with each new
 * picture, so browsers may cache each one for long.
 */
export function avatarPath(userId: string, assetId: string): string {
  return `/api/users/${encodeURIComponent(userId)}/avatar?v=${encodeURIComponent(assetId)}`;
}

export type AvatarRejection = "unsupported-type" | "dimensions" | "too-large" | "quota";

/**
 * Stores a new picture for the account (PNG or JPEG, square, at most twice AVATAR_SIZE) and shows it from now on;
 * the previous picture is removed. Counts against the account's storage like every other upload.
 */
export async function storeAvatar(
  deps: { db: Database; storage: StorageProvider },
  userId: string,
  bytes: Uint8Array,
): Promise<{ ok: true; image: string } | { ok: false; reason: AvatarRejection }> {
  if (bytes.byteLength > AVATAR_MAX_BYTES) return { ok: false, reason: "too-large" };
  const info = readRasterInfo(bytes);
  if (!info) return { ok: false, reason: "unsupported-type" };
  if (info.width !== info.height || info.width < 16 || info.width > AVATAR_SIZE * 2) return { ok: false, reason: "dimensions" };
  const previous = await avatarAssets(deps.db, userId);
  const previousBytes = previous.reduce((total, asset) => total + asset.byteSize, 0);
  if ((await storedBytesForOwner(deps.db, userId)) - previousBytes + bytes.byteLength > STORAGE_QUOTA_BYTES) return { ok: false, reason: "quota" };

  const storageKey = await deps.storage.put(bytes, info.kind);
  const id = randomUUID();
  const image = avatarPath(userId, id);
  try {
    await deps.db.transaction(async (tx) => {
      await tx.insert(assets).values({
        id,
        ownerId: userId,
        kind: AVATAR_KIND,
        mime: MIME[info.kind],
        byteSize: bytes.byteLength,
        width: info.width,
        height: info.height,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        storageKey,
        status: "active",
      });
      await tx.update(user).set({ image, updatedAt: new Date() }).where(eq(user.id, userId));
    });
  } catch (error) {
    await deps.storage.remove(storageKey);
    throw error;
  }
  await removeAssets(deps, previous);
  return { ok: true, image };
}

/** Back to the default icon: the picture is removed. */
export async function removeAvatar(deps: { db: Database; storage: StorageProvider }, userId: string): Promise<void> {
  const previous = await avatarAssets(deps.db, userId);
  await deps.db.update(user).set({ image: null, updatedAt: new Date() }).where(eq(user.id, userId));
  await removeAssets(deps, previous);
}

/** The storage key of the account's current picture, or null (none, or a deleted account). */
export async function currentAvatarKey(db: Database, userId: string): Promise<string | null> {
  const [row] = await db
    .select({ storageKey: assets.storageKey })
    .from(assets)
    .innerJoin(user, eq(user.id, assets.ownerId))
    .where(and(eq(assets.ownerId, userId), eq(assets.kind, AVATAR_KIND), isNull(user.deletedAt)))
    .orderBy(desc(assets.createdAt))
    .limit(1);
  return row?.storageKey ?? null;
}

function avatarAssets(db: Database, userId: string) {
  return db.select().from(assets).where(and(eq(assets.ownerId, userId), eq(assets.kind, AVATAR_KIND)));
}

async function removeAssets(deps: { db: Database; storage: StorageProvider }, rows: ReadonlyArray<{ id: string; storageKey: string }>): Promise<void> {
  for (const row of rows) {
    await deps.db.delete(assets).where(eq(assets.id, row.id));
    // The row is gone, so the file is unreachable either way; a failed delete only leaves an orphaned file.
    await deps.storage.remove(row.storageKey).catch(() => undefined);
  }
}
