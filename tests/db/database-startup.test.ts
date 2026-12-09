// @vitest-environment node
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { MigrationFailedError } from "@mi/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, describe, expect, it, vi } from "vitest";

const temporaryFolders: string[] = [];

function temporaryFolder(): string {
  const folder = mkdtempSync(path.join(tmpdir(), "database-startup-"));
  temporaryFolders.push(folder);
  return folder;
}

/** The app's client module with a fresh process-wide handle, configured by the given variables only. */
async function appDatabase(env: Record<string, string | undefined>) {
  for (const name of ["VERCEL", "DB_DRIVER", "DB_PGLITE_DIR", "DB_POOL_MAX", "DATABASE_URL"]) {
    vi.stubEnv(name, env[name]);
  }
  (globalThis as { __patchDatabaseHandle?: unknown }).__patchDatabaseHandle = undefined;
  vi.resetModules();
  return import("@/lib/db/client");
}

afterEach(() => {
  vi.unstubAllEnvs();
  (globalThis as { __patchDatabaseHandle?: unknown }).__patchDatabaseHandle = undefined;
  for (const folder of temporaryFolders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("database configuration", () => {
  it.each([
    ["no driver is set", {}, "DB_DRIVER=postgres"],
    ["PGlite is chosen", { DB_DRIVER: "pglite", DB_PGLITE_DIR: "memory://" }, "DB_DRIVER=postgres"],
    ["Postgres has no URL", { DB_DRIVER: "postgres" }, "DATABASE_URL is required"],
  ])("refuses to start on Vercel when %s", async (_case, env, message) => {
    const { getDatabase } = await appDatabase({ VERCEL: "1", ...env });
    await expect(getDatabase()).rejects.toThrow(message);
  });

  it.each([
    ["DB_DRIVER is unset, even with a PGlite directory", { DB_PGLITE_DIR: "memory://" }, "DB_DRIVER"],
    ["PGlite has no directory", { DB_DRIVER: "pglite" }, "DB_PGLITE_DIR"],
    ["Postgres has no URL", { DB_DRIVER: "postgres" }, "DATABASE_URL"],
  ])("fails with CONFIG_MISSING when %s", async (_case, env, name) => {
    const { getDatabase } = await appDatabase(env);
    await expect(getDatabase()).rejects.toMatchObject({ code: "CONFIG_MISSING", message: expect.stringContaining(name) });
  });

  it("opens once for parallel first calls", async () => {
    const { getDatabase } = await appDatabase({ DB_DRIVER: "pglite", DB_PGLITE_DIR: path.join(temporaryFolder(), "pglite") });
    const [first, second] = await Promise.all([getDatabase(), getDatabase()]);
    expect(second).toBe(first);
    await first.close();
  });
});

/** The migrations folder cut to its first `count` entries. */
function firstMigrations(count: number): string {
  const folder = temporaryFolder();
  cpSync("drizzle", folder, { recursive: true });
  const journalPath = path.join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: unknown[] };
  journal.entries = journal.entries.slice(0, count);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const allMigrations = (JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as { entries: unknown[] }).entries.length;
const JOURNAL = "select id, hash, created_at from drizzle.__drizzle_migrations order by id";

/** A database directory as drizzle's own migrator (used before @mi/db) left it, with one account. */
async function databaseFromDrizzle(count: number) {
  const directory = path.join(temporaryFolder(), "pglite");
  const client = new PGlite(directory);
  await migrate(drizzle(client), { migrationsFolder: firstMigrations(count) });
  await client.query(`insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ('u1', 'Kept', 'kept@example.test', true, now(), now())`);
  const journal = (await client.query(JOURNAL)).rows;
  await client.close();

  const copy = path.join(temporaryFolder(), "pglite");
  cpSync(directory, copy, { recursive: true });
  return { copy, journal };
}

describe("startup on an existing database", () => {
  it.each([
    ["an up-to-date", allMigrations],
    ["an older", 6],
  ])("keeps the journal and the data of %s database", async (_case, count) => {
    const { copy, journal } = await databaseFromDrizzle(count);

    for (let start = 1; start <= 2; start += 1) {
      const { ensureDatabase, getDatabase } = await appDatabase({ DB_DRIVER: "pglite", DB_PGLITE_DIR: copy });
      await ensureDatabase();
      const handle = await getDatabase();
      const { user } = await import("@/lib/db/auth-schema");
      expect(await handle.db.select({ name: user.name }).from(user)).toEqual([{ name: "Kept" }]);
      await handle.close();
      expect(existsSync(`${copy}.lock`)).toBe(false);
    }

    const client = new PGlite(copy);
    const after = (await client.query(JOURNAL)).rows;
    await client.close();
    expect(after).toHaveLength(allMigrations);
    expect(after.slice(0, count)).toEqual(journal);
  }, 30_000);

  it("fails the startup with MigrationFailedError when a migration cannot run", async () => {
    const directory = path.join(temporaryFolder(), "pglite");
    const client = new PGlite(directory);
    await client.query(`create table "user" (unrelated text)`);
    await client.close();

    const { ensureDatabase, getDatabase } = await appDatabase({ DB_DRIVER: "pglite", DB_PGLITE_DIR: directory });
    // vi.resetModules() gives the app its own copy of the class, so compare by name and code.
    const failure = { name: MigrationFailedError.name, code: "DB_MIGRATION_FAILED" };
    await expect(ensureDatabase()).rejects.toMatchObject(failure);
    // A later request tries again and fails again: it never runs on a half-migrated database.
    await expect(ensureDatabase()).rejects.toMatchObject(failure);
    await (await getDatabase()).close();
  }, 30_000);

  it("tries again after a failed first migrate", async () => {
    const { ensureDatabase, getDatabase } = await appDatabase({ DB_DRIVER: "pglite", DB_PGLITE_DIR: "memory://" });
    const handle = await getDatabase();
    const migration = vi.spyOn(handle, "migrate").mockRejectedValueOnce(new Error("connection lost"));

    await expect(ensureDatabase()).rejects.toThrow("connection lost");
    await expect(ensureDatabase()).resolves.toBeUndefined();
    await ensureDatabase();

    expect(migration).toHaveBeenCalledTimes(2);
    await handle.close();
  }, 30_000);
});
