// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ensureDatabase } from "@/lib/db/client";
import { createTestDatabase } from "../helpers/database";
import { clearPasswordFailures, LOCK_WINDOW_MS, MAX_PASSWORD_FAILURES, recordPasswordFailure, passwordLockedUntil } from "@/lib/auth/password-attempts";

const T0 = new Date("2026-11-28T09:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

async function setup() {
  const handle = await createTestDatabase();
  await ensureDatabase(handle);
  return { db: handle.db, cleanup: () => handle.close() };
}

describe("wrong backup passwords", () => {
  it("lock the account after the limit until the window from the first one ends", async () => {
    const { db, cleanup } = await setup();
    for (let failure = 1; failure < MAX_PASSWORD_FAILURES; failure += 1) {
      expect((await recordPasswordFailure(db, "owner", at(failure * 1000))).failures).toBe(failure);
      expect(await passwordLockedUntil(db, "owner", at(failure * 1000))).toBeNull();
    }
    const last = await recordPasswordFailure(db, "owner", at(60_000));
    expect(last).toEqual({ failures: MAX_PASSWORD_FAILURES, windowEndsAt: at(1000 + LOCK_WINDOW_MS) });
    expect(await passwordLockedUntil(db, "owner", at(60_000))).toEqual(at(1000 + LOCK_WINDOW_MS));
    // Another account is not affected.
    expect(await passwordLockedUntil(db, "someone-else", at(60_000))).toBeNull();
    // After the window, counting starts over.
    expect(await passwordLockedUntil(db, "owner", at(1000 + LOCK_WINDOW_MS))).toBeNull();
    expect((await recordPasswordFailure(db, "owner", at(1000 + LOCK_WINDOW_MS))).failures).toBe(1);
    await cleanup();
  });

  it("count parallel attempts one by one, so none slips past the limit", async () => {
    const { db, cleanup } = await setup();
    const results = await Promise.all(Array.from({ length: 8 }, () => recordPasswordFailure(db, "owner", T0)));
    expect(results.map((result) => result.failures).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    await cleanup();
  });

  it("start over after a right password", async () => {
    const { db, cleanup } = await setup();
    for (let failure = 0; failure < MAX_PASSWORD_FAILURES; failure += 1) await recordPasswordFailure(db, "owner", T0);
    await clearPasswordFailures(db, "owner");
    expect(await passwordLockedUntil(db, "owner", T0)).toBeNull();
    expect((await recordPasswordFailure(db, "owner", T0)).failures).toBe(1);
    await cleanup();
  });
});
