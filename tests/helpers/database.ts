import path from "node:path";
import { createDatabase } from "@mi/db";
import * as schema from "@/lib/db/schema";

/** A PGlite database of its own, never the configured one. Pass a temporary directory for a file-backed one. */
export function createTestDatabase(directory = "memory://", migrationsFolder = path.join(process.cwd(), "drizzle")) {
  return createDatabase({ schema, migrationsFolder, env: { DB_DRIVER: "pglite", DB_PGLITE_DIR: directory } });
}

export type TestDatabaseHandle = Awaited<ReturnType<typeof createTestDatabase>>;
