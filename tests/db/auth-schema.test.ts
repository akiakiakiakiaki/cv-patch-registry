// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";

// The ESM build of drizzle-kit/api cannot be loaded ("Dynamic require is not supported"), the CJS build can.
const { generateDrizzleJson, generateMigration } = createRequire(import.meta.url)("drizzle-kit/api") as typeof import("drizzle-kit/api");

type Snapshot = ReturnType<typeof generateDrizzleJson>;

const readJson = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../drizzle/meta/${path}`, import.meta.url), "utf8")) as T;

const latest = readJson<{ entries: { idx: number }[] }>("_journal.json").entries.at(-1)!;
const migrated = readJson<Snapshot>(`${String(latest.idx).padStart(4, "0")}_snapshot.json`);

describe("database schema", () => {
  const current = generateDrizzleJson(schema, migrated.id);

  it("needs no migration", async () => {
    expect(await generateMigration(migrated, current)).toEqual([]);
  });

  // Compares columns, types, defaults, nullability, indexes, unique and check constraints, and foreign keys.
  it.each(["user", "session", "account", "verification", "rateLimit"])("defines the %s table as migrated", (name) => {
    const key = `public.${name}` as const;
    expect(current.tables[key]).toBeDefined();
    // Round trip through JSON: the stored snapshot has no `undefined` properties.
    expect(JSON.parse(JSON.stringify(current.tables[key]))).toEqual(migrated.tables[key]);
  });
});
