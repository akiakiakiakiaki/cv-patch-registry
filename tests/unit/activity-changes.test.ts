import { describe, expect, it } from "vitest";
import { layoutChanges, mergeChanges, patchChanges } from "@/lib/activity/activity-changes";
import { behringerProton } from "@/lib/instruments/behringer-proton/definition";

const layout = behringerProton.layout;
const empty = { knobs: {}, switches: {}, leds: {}, cables: [] };

describe("changes for the activity log", () => {
  it("keep the last state of each element, relative to the start of the entry", () => {
    expect(mergeChanges({ "knob:a": 45 }, { "knob:a": 96 })).toEqual({ "knob:a": 96 });
    expect(mergeChanges({ "cable:a>b": "added" }, { "cable:a>b": "changed" })).toEqual({ "cable:a>b": "added" });
    expect(mergeChanges({ "cable:a>b": "added" }, { "cable:a>b": "removed" })).toEqual({});
    expect(mergeChanges({ "cable:a>b": "removed" }, { "cable:a>b": "added" })).toEqual({ "cable:a>b": "changed" });
  });

  it("of a patch: values, cables by their ends, name and tags", () => {
    const before = { data: { ...empty, knobs: { k1: 10, k2: 20 }, cables: [{ from: "o1", to: "i1", colorId: "red" as const }] }, name: "A", description: null, tags: ["acid"] };
    const after = {
      data: { ...empty, knobs: { k1: 10, k2: 30 }, switches: { s1: true }, cables: [{ from: "o2", to: "i2", colorId: "blue" as const }] },
      name: "B",
      description: null,
      tags: ["acid", "bass"],
    };
    expect(patchChanges(before, after)).toEqual({
      "knob:k2": 30,
      "switch:s1": true,
      "cable:o2>i2": "added",
      "cable:o1>i1": "removed",
      name: "B",
      tags: ["acid", "bass"],
    });
    expect(patchChanges(before, before)).toEqual({});
  });

  it("of a synth: controls added, removed or changed, and the panel", () => {
    const [first, second] = layout.knobs;
    const changed = { ...layout, knobs: [{ ...first!, x: first!.x + 1 }, ...layout.knobs.slice(2)] };
    expect(layoutChanges({ layout, name: "P", panelAssetId: "a" }, { layout: changed, name: "P", panelAssetId: "b" })).toEqual({
      [`knob:${first!.id}`]: "changed",
      [`knob:${second!.id}`]: "removed",
      panel: "changed",
    });
  });
});
