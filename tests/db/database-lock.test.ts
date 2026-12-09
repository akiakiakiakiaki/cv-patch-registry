// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { DatabaseLockedError } from "@mi/db";
import { createTestDatabase } from "../helpers/database";

function freshDirectory(): string {
  return path.join(mkdtempSync(path.join(tmpdir(), "pglite-lock-")), "pglite");
}

describe("database lock", () => {
  it("keeps committed data across a close and reopen", async () => {
    const dir = freshDirectory();
    const first = await createTestDatabase(dir);
    await first.db.execute(sql`create table persistence_check (value text not null)`);
    await first.db.execute(sql`insert into persistence_check (value) values ('survives restart')`);
    await first.close();

    const reopened = await createTestDatabase(dir);
    const result = (await reopened.db.execute(sql`select value from persistence_check`)) as unknown as { rows: { value: string }[] };
    expect(result.rows[0]?.value).toBe("survives restart");
    await reopened.close();
  }, 20_000);

  it("refuses a second open while the first one is alive", async () => {
    const dir = freshDirectory();
    const first = await createTestDatabase(dir);
    await expect(createTestDatabase(dir)).rejects.toBeInstanceOf(DatabaseLockedError);
    await first.close();
  }, 20_000);

  it("releases the lock on close so the directory can be reopened", async () => {
    const dir = freshDirectory();
    const first = await createTestDatabase(dir);
    await first.close();
    expect(existsSync(`${dir}.lock`)).toBe(false);
    const second = await createTestDatabase(dir);
    expect(((await second.db.execute(sql`select 1 as ok`)) as unknown as { rows: { ok: number }[] }).rows[0]?.ok).toBe(1);
    await second.close();
  }, 20_000);

  it("takes over a lock left behind by a dead process", async () => {
    const dir = freshDirectory();
    writeFileSync(`${dir}.lock`, "999999");
    const handle = await createTestDatabase(dir);
    expect(readFileSync(`${dir}.lock`, "utf8")).toBe(String(process.pid));
    await handle.close();
  }, 20_000);
});

