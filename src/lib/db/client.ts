import path from "node:path";
import { createDatabase, type Database as LibraryDatabase, type DatabaseHandle as LibraryHandle } from "@mi/db";
import * as schema from "@/lib/db/schema";
import { seedBuiltInSynths } from "@/lib/db/seed";

export type Database = LibraryDatabase<typeof schema>;
export type DatabaseHandle = LibraryHandle<typeof schema>;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

const migrationsByHandle = new WeakMap<DatabaseHandle, Promise<void>>();

const globalForDatabase = globalThis as typeof globalThis & {
  __patchDatabaseHandle?: Promise<DatabaseHandle>;
};

/** Vercel has no persistent disk, so only a configured Postgres server is accepted there. */
function assertPersistentOnVercel(): void {
  if (process.env.VERCEL !== "1") return;
  if (process.env.DB_DRIVER !== "postgres") {
    throw new Error("PGlite is not a persistent Vercel database; set DB_DRIVER=postgres");
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required when DB_DRIVER=postgres");
  }
}

/** The library reads and checks the DB_* settings (`readDbConfig`) and guards a PGlite directory with a lock. */
async function openDatabase(): Promise<DatabaseHandle> {
  assertPersistentOnVercel();
  const handle = await createDatabase({ schema, migrationsFolder: MIGRATIONS_FOLDER });
  registerShutdown(handle);
  return handle;
}

/** Shared handle per process. Stored on globalThis so Next.js dev reloads reuse it. */
export function getDatabase(): Promise<DatabaseHandle> {
  // The promise is stored at once, so parallel first calls do not open (and lock) the database twice.
  globalForDatabase.__patchDatabaseHandle ??= openDatabase().catch((error: unknown) => {
    globalForDatabase.__patchDatabaseHandle = undefined;
    throw error;
  });
  return globalForDatabase.__patchDatabaseHandle;
}

/**
 * On Ctrl+C or a termination signal, close the database first, then let the signal do its normal work.
 * A killed process without this leaves the files in an unclean state.
 */
function registerShutdown(handle: DatabaseHandle): void {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void handle.close().finally(() => process.kill(process.pid, signal));
    });
  }
}

/**
 * Applies pending SQL migrations and mirrors built-in synths, once per database handle.
 * Server entry points (auth route, session helpers, data routes) await this before the first query.
 * A failed run is not kept, so a transient connection error does not break the instance: the next call tries again.
 */
export async function ensureDatabase(handle?: DatabaseHandle): Promise<void> {
  const target = handle ?? (await getDatabase());
  let migration = migrationsByHandle.get(target);
  if (!migration) {
    migration = target
      .migrate()
      .then(() => seedBuiltInSynths(target.db))
      .catch((error: unknown) => {
        migrationsByHandle.delete(target);
        throw error;
      });
    migrationsByHandle.set(target, migration);
  }
  return migration;
}
