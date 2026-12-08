import { behringerProton } from "@/lib/instruments/behringer-proton/definition";

/** Built-in synths kept next to their editable clones until they are removed. */
export const LEGACY_SYNTH_SLUGS: readonly string[] = [behringerProton.id];

/**
 * Legacy synths and their patches are hidden everywhere (lists, views, links, saving) unless
 * FEATURE_LEGACY_SYNTHS is exactly "true". Their data stays in the database.
 */
export function legacySynthsVisible(): boolean {
  return process.env.FEATURE_LEGACY_SYNTHS === "true";
}

export function hiddenSynthSlugs(): readonly string[] {
  return legacySynthsVisible() ? [] : LEGACY_SYNTH_SLUGS;
}
