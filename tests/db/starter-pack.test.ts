// @vitest-environment node
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDatabase, ensureDatabase } from "@/lib/db/client";
import { assets, user } from "@/lib/db/schema";
import { listPatchesWithSynth } from "@/lib/repositories/patches-repository";
import { findSynthBySlug } from "@/lib/repositories/synths-repository";
import { installStarterPack } from "@/lib/setup/starter-pack";
import starterPatch from "@/lib/setup/starter-pack/misty.json";
import { LocalFsStorage } from "@/lib/storage/local-fs-storage";

async function setup() {
  const handle = createDatabase("memory://");
  await ensureDatabase(handle);
  const uploadRoot = mkdtempSync(path.join(tmpdir(), "starter-up-"));
  const storage = new LocalFsStorage(uploadRoot, mkdtempSync(path.join(tmpdir(), "starter-tmp-")));
  await handle.db.insert(user).values({ id: "olga", name: "Olga", email: "olga@example.test", emailVerified: true, role: "owner" });
  return { db: handle.db, storage, uploadRoot, cleanup: () => handle.client.close() };
}

describe("the starter pack", () => {
  it("adds the Proton as an approved synth of the owner and Misty as a private patch on it", async () => {
    const { db, storage, uploadRoot, cleanup } = await setup();
    expect(await installStarterPack({ db, storage }, "olga")).toEqual({ ok: true });

    const synth = await findSynthBySlug(db, "behringer-proton-v2");
    expect(synth).toMatchObject({ displayName: "Behringer Proton", ownerId: "olga" });
    expect(synth?.approvedAt).not.toBeNull();
    const [panel] = await db.select().from(assets);
    expect(panel).toMatchObject({ ownerId: "olga", width: 2048, height: 653 });
    expect(existsSync(path.join(uploadRoot, panel!.storageKey))).toBe(true);

    const rows = await listPatchesWithSynth(db, { synthSlug: "behringer-proton-v2", includeHidden: true, viewer: { id: "olga" } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.patch).toMatchObject({ name: "Misty", visibility: "private", ownerId: "olga" });
    // Every value of the snapshot survives the checks against the layout.
    expect(rows[0]!.patch.data).toMatchObject(starterPatch.data);
    await cleanup();
  });

  it("is refused a second time instead of adding a duplicate", async () => {
    const { db, storage, cleanup } = await setup();
    await installStarterPack({ db, storage }, "olga");
    expect(await installStarterPack({ db, storage }, "olga")).toEqual({ ok: false, error: "already-installed" });
    // Refused before uploading anything: no second panel.
    expect(await db.select().from(assets)).toHaveLength(1);
    await cleanup();
  });
});
