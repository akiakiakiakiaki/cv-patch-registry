import type { PatchData } from "@/lib/domain/types";
import type { InstrumentLayout } from "@/lib/instrument/layout";

/** What happened to an element within one entry: its last value, or added / removed / changed. */
export type ChangeValue = string | number | boolean | readonly string[] | null;
export type Changes = Record<string, ChangeValue>;

const ADDED = "added";
const REMOVED = "removed";
const CHANGED = "changed";

/**
 * Adds new changes to those already collected in an entry: only the last state of each element is kept. Relative to
 * the start of the entry, something added and then changed is still "added", added and removed again is nothing,
 * removed and added again is "changed".
 */
export function mergeChanges(collected: Changes, next: Changes): Changes {
  const merged: Changes = { ...collected };
  for (const [key, value] of Object.entries(next)) {
    const before = merged[key];
    if (before === ADDED && value === CHANGED) continue;
    if (before === ADDED && value === REMOVED) delete merged[key];
    else if (before === REMOVED && value === ADDED) merged[key] = CHANGED;
    else merged[key] = value;
  }
  return merged;
}

const cableKey = (cable: { from: string; to: string }) => `cable:${cable.from}>${cable.to}`;

/** The changes of one patch save: knob values, switches, LEDs, cables (by their ends), name, description, tags. */
export function patchChanges(
  before: { data: PatchData; name: string; description: string | null; tags: readonly string[] },
  after: { data: PatchData; name: string; description: string | null; tags: readonly string[] },
): Changes {
  const changes: Changes = {};
  for (const [kind, key] of [["knobs", "knob"], ["switches", "switch"], ["leds", "led"]] as const) {
    const old = before.data[kind] as Record<string, number | boolean>;
    const now = after.data[kind] as Record<string, number | boolean>;
    for (const id of new Set([...Object.keys(old), ...Object.keys(now)])) {
      if (old[id] !== now[id]) changes[`${key}:${id}`] = now[id] ?? null;
    }
  }
  const oldCables = new Map(before.data.cables.map((cable) => [cableKey(cable), cable.colorId]));
  const newCables = new Map(after.data.cables.map((cable) => [cableKey(cable), cable.colorId]));
  for (const [key, color] of newCables) {
    if (!oldCables.has(key)) changes[key] = ADDED;
    else if (oldCables.get(key) !== color) changes[key] = CHANGED;
  }
  for (const key of oldCables.keys()) if (!newCables.has(key)) changes[key] = REMOVED;
  if (before.name !== after.name) changes.name = after.name;
  if ((before.description ?? "") !== (after.description ?? "")) changes.description = CHANGED;
  if (before.tags.join(",") !== after.tags.join(",")) changes.tags = [...after.tags];
  return changes;
}

/** The changes of one synth save: controls and ports added, removed or changed (by id), name, categories, panel. */
export function layoutChanges(
  before: { layout: InstrumentLayout; name: string; panelAssetId: string | null },
  after: { layout: InstrumentLayout; name: string; panelAssetId: string | null },
): Changes {
  const changes: Changes = {};
  for (const [kind, key] of [["knobs", "knob"], ["switches", "switch"], ["leds", "led"], ["ports", "port"]] as const) {
    const old = new Map(before.layout[kind].map((element) => [element.id, JSON.stringify(element)]));
    const now = new Map(after.layout[kind].map((element) => [element.id, JSON.stringify(element)]));
    for (const [id, json] of now) {
      if (!old.has(id)) changes[`${key}:${id}`] = ADDED;
      else if (old.get(id) !== json) changes[`${key}:${id}`] = CHANGED;
    }
    for (const id of old.keys()) if (!now.has(id)) changes[`${key}:${id}`] = REMOVED;
  }
  if (before.name !== after.name) changes.name = after.name;
  if (JSON.stringify(before.layout.categories ?? []) !== JSON.stringify(after.layout.categories ?? [])) changes.categories = CHANGED;
  if (before.panelAssetId !== after.panelAssetId) changes.panel = CHANGED;
  return changes;
}
