// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordFailedSignIn, recordPasswordChange, recordSignIn } from "@/lib/activity/auth-activity";
import { ensureDatabase } from "@/lib/db/client";
import { createTestDatabase } from "../helpers/database";
import { activityLog, user } from "@/lib/db/schema";
import { behringerProton } from "@/lib/instruments/behringer-proton/definition";
import type { MailContent } from "@/lib/mail/mail-templates";
import type { Mailer } from "@/lib/mail/mailer";
import { createPatch, deletePatch, updatePatch } from "@/lib/patches/patch-service";
import { collectUserData, deleteUserData } from "@/lib/repositories/user-data-repository";
import { changeUser } from "@/lib/users/user-admin";

const KNOB = behringerProton.layout.knobs[0]!.id;
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function setup() {
  const handle = await createTestDatabase();
  await ensureDatabase(handle);
  const db = handle.db;
  await db.insert(user).values([
    { id: "olli", name: "Olli", email: "olli@example.test", emailVerified: true, role: "owner" },
    { id: "pia", name: "Pia", email: "pia@example.test", emailVerified: true },
  ]);
  const sent: Array<{ to: string; content: MailContent }> = [];
  const mailer: Mailer = { send: vi.fn(async (to, content) => void sent.push({ to: to.email, content })) };
  const entries = () => db.select().from(activityLog).orderBy(activityLog.startedAt);
  return { db, sent, mailer, entries, cleanup: () => handle.close() };
}

// The fixtures use the legacy Proton, which is hidden by default.
beforeEach(() => {
  vi.stubEnv("FEATURE_LEGACY_SYNTHS", "true");
});

describe("recording activity", () => {
  it("collects saves of a patch, records publishing apart, and its deletion", async () => {
    const env = await setup();
    const created = await createPatch(env.db, { id: "pia" }, { synthSlug: behringerProton.id, name: "Bass" });
    if (!created.ok) throw new Error("setup failed");
    await updatePatch(env.db, { id: "pia" }, created.id, { name: "Bass", expectedRevision: 1, data: { knobs: { [KNOB]: 45 } } });
    await updatePatch(env.db, { id: "pia" }, created.id, { name: "Acid bass", expectedRevision: 2, data: { knobs: { [KNOB]: 96 } } });
    await updatePatch(env.db, { id: "pia" }, created.id, { name: "Acid bass", expectedRevision: 3, visibility: "public", data: { knobs: { [KNOB]: 96 } } });
    await deletePatch(env.db, { id: "pia" }, created.id);
    const entries = await env.entries();
    expect(entries.map((entry) => entry.action)).toEqual(["patch.create", "patch.edit", "patch.publish", "patch.delete"]);
    expect(entries[1]).toMatchObject({ count: 2, targetId: created.id, details: { [`knob:${KNOB}`]: 96, name: "Acid bass" } });
    await env.cleanup();
  });

  it("records admin actions with whom they concern", async () => {
    const env = await setup();
    await changeUser(env.db, { id: "olli", role: "owner" }, "pia", { active: false });
    expect(await env.entries()).toEqual([expect.objectContaining({ action: "user.deactivate", category: "admin", actorId: "olli", targetType: "user", targetId: "pia" })]);
    await env.cleanup();
  });

  it("records sign-ins with browser and system only, and tells owners about a new device of an owner", async () => {
    const env = await setup();
    const deps = { db: env.db, mailer: () => env.mailer };
    await recordSignIn(deps, { userId: "olli", userAgent: FIREFOX });
    await recordSignIn(deps, { userId: "olli", userAgent: FIREFOX });
    await recordSignIn(deps, { userId: "olli", userAgent: SAFARI });
    await recordSignIn(deps, { userId: "pia", userAgent: SAFARI });
    expect(env.sent.map((mail) => mail.content.subject)).toEqual(["Owner account signed in on a new device", "Owner account signed in on a new device"]);
    expect(env.sent[1]!.content.text).toContain("with Safari on iOS");
    const signIns = await env.entries();
    expect(signIns).toHaveLength(4);
    expect(signIns[0]!.details).toEqual({ browser: "Firefox", os: "Linux" });
    await env.cleanup();
  });

  it("collects wrong passwords at sign-in per account without the address, and tells owners about owner passwords", async () => {
    const env = await setup();
    await recordFailedSignIn(env.db, "PIA@example.test");
    await recordFailedSignIn(env.db, "pia@example.test");
    await recordFailedSignIn(env.db, "nobody@example.test");
    const failures = await env.entries();
    expect(failures.map((entry) => [entry.actorId, entry.count])).toEqual([["pia", 2], [null, 1]]);
    expect(JSON.stringify(failures)).not.toContain("example.test");

    await recordPasswordChange({ db: env.db, mailer: () => env.mailer }, "pia", "change");
    expect(env.sent).toEqual([]);
    await recordPasswordChange({ db: env.db, mailer: () => env.mailer }, "olli", "reset");
    expect(env.sent.map((mail) => mail.content.subject)).toEqual(["Owner password reset"]);
    await env.cleanup();
  });

  it("are part of the own data export and lose their author when the account is deleted", async () => {
    const env = await setup();
    await recordSignIn({ db: env.db, mailer: () => env.mailer }, { userId: "pia", userAgent: FIREFOX });
    expect((await collectUserData(env.db, "pia"))!.activity).toEqual([expect.objectContaining({ action: "auth.sign-in" })]);
    await env.db.update(user).set({ disabledAt: new Date() }).where(eq(user.id, "pia"));
    await deleteUserData(env.db, "pia");
    expect((await env.entries()).map((entry) => [entry.action, entry.actorId])).toEqual([["auth.sign-in", null]]);
    await env.cleanup();
  });
});
