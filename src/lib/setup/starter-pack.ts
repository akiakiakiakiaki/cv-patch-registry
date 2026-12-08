import { readFile } from "node:fs/promises";
import path from "node:path";
import { storePanelUpload } from "@/lib/assets/asset-service";
import type { Database } from "@/lib/db/client";
import { createPatch } from "@/lib/patches/patch-service";
import { findSynthBySlug, setSynthApproval } from "@/lib/repositories/synths-repository";
import starterPatch from "@/lib/setup/starter-pack/misty.json";
import starterSynth from "@/lib/setup/starter-pack/behringer-proton.json";
import type { StorageProvider } from "@/lib/storage/storage-provider";
import { createSynth } from "@/lib/synths/synth-service";

/** Read at runtime; next.config.mjs includes it in the server bundle. */
const PANEL_FILE = path.join(/* turbopackIgnore: true */ process.cwd(), "src/lib/setup/starter-pack/behringer-proton-panel.png");

export type StarterPackResult = { ok: true } | { ok: false; error: string };

/**
 * What the first-run setup can add for the new owner: the Behringer Proton as an ordinary synth (panel, layout,
 * approved) and the example patch "Misty", private. Taken from a snapshot in starter-pack/, so it does not depend on
 * the built-in legacy Proton. Goes through the same services as the editor, with their checks and activity entries.
 */
export async function installStarterPack(deps: { db: Database; storage: StorageProvider }, ownerId: string): Promise<StarterPackResult> {
  const owner = { id: ownerId };
  if (await findSynthBySlug(deps.db, starterSynth.slug)) return { ok: false, error: "already-installed" };
  const panel = await storePanelUpload(deps, owner, new Uint8Array(await readFile(PANEL_FILE)));
  if (!panel.ok) return { ok: false, error: `panel: ${panel.reason}` };
  const synth = await createSynth(deps.db, owner, { ...starterSynth, panelAssetId: panel.panel.id });
  if (!synth.ok) return { ok: false, error: `synth: ${synth.error}` };
  const created = await findSynthBySlug(deps.db, starterSynth.slug);
  if (!created || !(await setSynthApproval(deps.db, created.id, true))) return { ok: false, error: "synth: approval" };
  const patch = await createPatch(deps.db, owner, { ...starterPatch, synthSlug: starterSynth.slug, visibility: "private" });
  return patch.ok ? { ok: true } : { ok: false, error: `patch: ${patch.error}` };
}
