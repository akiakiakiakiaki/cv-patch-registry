// @vitest-environment node
import { describe, expect, it } from "vitest";
import { attemptsFor } from "@/lib/auth/attempts";
import { ensureDatabase } from "@/lib/db/client";
import { verification } from "@/lib/db/schema";
import { createTestDatabase } from "../helpers/database";

const T0 = new Date("2026-11-28T09:00:00Z");
const WINDOW_MS = 15 * 60 * 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

async function setup() {
  const handle = await createTestDatabase();
  await ensureDatabase(handle);
  return { db: handle.db, attempts: attemptsFor(handle.db), cleanup: () => handle.close() };
}

describe("attempt counting", () => {
  it("locks after 5 failures until 15 minutes after the first one, then starts over", async () => {
    const { attempts, cleanup } = await setup();
    expect(attempts.maxFailures).toBe(5);
    for (let failure = 1; failure < 5; failure += 1) {
      expect((await attempts.recordPasswordFailure("owner", at(failure * 1000))).failures).toBe(failure);
      expect(await attempts.passwordLockedUntil("owner", at(failure * 1000))).toBeNull();
    }
    const windowEndsAt = at(1000 + WINDOW_MS);
    expect(await attempts.recordPasswordFailure("owner", at(60_000))).toEqual({ failures: 5, windowEndsAt });
    expect(await attempts.passwordLockedUntil("owner", at(60_000))).toEqual(windowEndsAt);
    expect(await attempts.passwordLockedUntil("someone-else", at(60_000))).toBeNull();
    expect(await attempts.passwordLockedUntil("owner", windowEndsAt)).toBeNull();
    expect((await attempts.recordPasswordFailure("owner", windowEndsAt)).failures).toBe(1);
    await cleanup();
  });

  it("starts over after a success", async () => {
    const { attempts, cleanup } = await setup();
    for (let failure = 0; failure < 5; failure += 1) await attempts.recordAttemptFailure("setup-token-failures:10.0.0.1", T0);
    await attempts.clearAttemptFailures("setup-token-failures:10.0.0.1");
    expect(await attempts.attemptsLockedUntil("setup-token-failures:10.0.0.1", T0)).toBeNull();
    expect((await attempts.recordAttemptFailure("setup-token-failures:10.0.0.1", T0)).failures).toBe(1);
    await cleanup();
  });

  it("keeps the row key of earlier password failures, so running locks survive the switch", async () => {
    const { db, attempts, cleanup } = await setup();
    await attempts.recordPasswordFailure("owner", T0);
    expect(await db.select({ id: verification.id }).from(verification)).toContainEqual({ id: "password-confirm-failures:owner" });
    await cleanup();
  });
});
