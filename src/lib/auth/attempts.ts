import { createAttempts } from "@mi/auth";
import type { Database } from "@/lib/db/client";
import { verification } from "@/lib/db/schema";

/**
 * Wrong secrets (passwords for protected actions, the setup token), counted by the library with its defaults: 5
 * failures within 15 minutes of the first one, per key, in the `verification` table.
 */
export function attemptsFor(db: Database) {
  return createAttempts({ db, tables: { verification } });
}
