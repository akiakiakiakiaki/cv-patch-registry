// @vitest-environment node
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { capChanges, DETAIL_KEY_LIMIT, EDIT_GAP_MS, EDIT_MAX_SPAN_MS, listActivity, maintainActivityLog, recordActivity, recordEditActivity } from "@/lib/activity/activity-log";
import { ensureDatabase } from "@/lib/db/client";
import { createTestDatabase } from "../helpers/database";
import { activityLog, user } from "@/lib/db/schema";

const T0 = new Date("2026-11-28T09:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

async function setup() {
  const handle = await createTestDatabase();
  await ensureDatabase(handle);
  await handle.db.insert(user).values({ id: "pia", name: "Pia", email: "pia@example.test", emailVerified: true });
  return { db: handle.db, cleanup: () => handle.close() };
}

const edit = (details: Record<string, string | number>, ms: number, target = "p1") =>
  ({ action: "patch.edit" as const, actorId: "pia", target: { type: "patch" as const, id: target }, details, now: at(ms) });

describe("the activity log", () => {
  it("collects editing the same patch in one entry, keeping only the last state of each element", async () => {
    const { db, cleanup } = await setup();
    for (const { now, ...input } of [edit({ "knob:tune": 45 }, 0), edit({ "knob:tune": 96, "cable:a>b": "added" }, MINUTE), edit({ "cable:a>b": "removed", name: "Acid" }, 2 * MINUTE)]) {
      await recordEditActivity(db, input, now);
    }
    const entries = await db.select().from(activityLog);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ category: "content", count: 3, startedAt: T0, lastAt: at(2 * MINUTE), details: { "knob:tune": 96, name: "Acid" } });
    await cleanup();
  });

  it("starts a new entry after a long pause, after the longest span, and for another patch", async () => {
    const { db, cleanup } = await setup();
    const steps = [edit({ a: 1 }, 0), edit({ a: 2 }, EDIT_GAP_MS + MINUTE), edit({ a: 3 }, EDIT_GAP_MS + 2 * MINUTE, "p2")];
    for (let ms = EDIT_GAP_MS + MINUTE; ms <= EDIT_GAP_MS + MINUTE + EDIT_MAX_SPAN_MS; ms += 20 * MINUTE) steps.push(edit({ b: ms }, ms));
    for (const { now, ...input } of steps) await recordEditActivity(db, input, now);
    const entries = await db.select().from(activityLog).orderBy(activityLog.startedAt);
    expect(entries.map((entry) => [entry.targetId, entry.count])).toEqual([["p1", 1], ["p1", 7], ["p2", 1], ["p1", 1]]);
    await cleanup();
  });

  it("can open an entry without a change, like the synth editor does", async () => {
    const { db, cleanup } = await setup();
    const opening = { action: "synth.edit" as const, actorId: "pia", target: { type: "synth" as const, id: "s1" } };
    await recordEditActivity(db, { ...opening, countsAsChange: false }, T0);
    await recordEditActivity(db, { ...opening, details: { "knob:k1": "added" } }, at(MINUTE));
    expect(await db.select({ count: activityLog.count, details: activityLog.details }).from(activityLog)).toEqual([{ count: 1, details: { "knob:k1": "added" } }]);
    await cleanup();
  });

  it("lists a limited number of elements per entry and counts the rest", () => {
    const many = Object.fromEntries(Array.from({ length: DETAIL_KEY_LIMIT + 5 }, (_, index) => [`knob:k${index}`, index]));
    const capped = capChanges({}, many);
    expect(Object.keys(capped)).toHaveLength(DETAIL_KEY_LIMIT + 1);
    expect(capped._more).toBe(5);
    // Elements already listed keep their last state.
    expect(capChanges(capped, { "knob:k0": 99 })["knob:k0"]).toBe(99);
  });

  it("shows names as they are now and deleted accounts as such", async () => {
    const { db, cleanup } = await setup();
    await recordActivity(db, { action: "auth.sign-in", actorId: "pia", details: { browser: "Firefox", os: "Linux" } }, T0);
    await recordActivity(db, { action: "user.deactivate", actorId: "pia", target: { type: "user", id: "pia" } }, at(MINUTE));
    let [deactivated, signIn] = await listActivity(db);
    expect(signIn).toMatchObject({ action: "auth.sign-in", category: "security", actor: { name: "Pia", deleted: false }, details: { browser: "Firefox" } });
    expect(deactivated!.target).toEqual({ type: "user", id: "pia", name: "Pia" });
    expect(await listActivity(db, { category: "admin" })).toHaveLength(1);
    expect(await listActivity(db, { before: at(MINUTE) })).toHaveLength(1);

    await db.update(user).set({ name: "", deletedAt: new Date() }).where(eq(user.id, "pia"));
    [deactivated] = await listActivity(db);
    expect(deactivated!.actor).toMatchObject({ deleted: true });
    expect(deactivated!.target!.name).toBeNull();
    await cleanup();
  });

  it("loads older entries without skipping any from the same moment", async () => {
    const { db, cleanup } = await setup();
    for (let index = 0; index < 3; index += 1) await recordActivity(db, { action: "auth.sign-in", actorId: "pia" }, T0);
    const first = await listActivity(db, { limit: 2 });
    const last = first.at(-1)!;
    const next = await listActivity(db, { before: new Date(last.lastAt), beforeId: last.id, limit: 2 });
    expect(next).toHaveLength(1);
    expect(new Set([...first, ...next].map((entry) => entry.id)).size).toBe(3);
    await cleanup();
  });

  it("condenses old content into one summary per account and day, and drops what is too old", async () => {
    const { db, cleanup } = await setup();
    const now = new Date("2026-11-28T12:00:00Z");
    const daysAgo = (days: number, hours = 10) => new Date(Date.UTC(2026, 10, 28 - days, hours));
    await recordActivity(db, { action: "patch.create", actorId: "pia" }, daysAgo(40));
    await recordEditActivity(db, { action: "patch.edit", actorId: "pia", target: { type: "patch", id: "p1" }, details: { a: 1 } }, daysAgo(40, 11));
    await recordEditActivity(db, { action: "patch.edit", actorId: "pia", target: { type: "patch", id: "p2" }, details: { a: 1 } }, daysAgo(40, 15));
    await recordActivity(db, { action: "patch.create", actorId: "pia" }, daysAgo(5));
    await recordActivity(db, { action: "auth.sign-in", actorId: "pia" }, daysAgo(200));
    await recordActivity(db, { action: "auth.sign-in", actorId: "pia" }, daysAgo(10));
    await recordActivity(db, { action: "summary.day", actorId: "pia" }, daysAgo(100));

    await maintainActivityLog(db, now);
    const entries = await db.select().from(activityLog).orderBy(activityLog.startedAt);
    expect(entries.map((entry) => entry.action)).toEqual(["summary.day", "auth.sign-in", "patch.create"]);
    expect(entries[0]).toMatchObject({ actorId: "pia", count: 3, details: { "patch.create": 1, "patch.edit": 2 }, startedAt: daysAgo(40, 0) });

    // Not again before it is due.
    await recordActivity(db, { action: "auth.sign-in", actorId: "pia" }, daysAgo(300));
    await maintainActivityLog(db, new Date(now.getTime() + DAY / 24));
    expect(await db.select().from(activityLog)).toHaveLength(4);
    await maintainActivityLog(db, new Date(now.getTime() + DAY));
    expect(await db.select().from(activityLog)).toHaveLength(3);
    await cleanup();
  });
});
