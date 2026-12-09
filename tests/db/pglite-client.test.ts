// @vitest-environment node
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDatabase } from "../helpers/database";

describe("PGlite database from @mi/db", () => {
  it("opens an in-memory Postgres and runs queries through Drizzle", async () => {
    const handle = await createTestDatabase();
    const result = (await handle.db.execute(sql`select 1 as value`)) as unknown as { rows: { value: number }[] };
    expect(handle.provider).toBe("pglite");
    expect(result.rows[0]?.value).toBe(1);
    await handle.close();
  });
});
