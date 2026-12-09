import path from "node:path";
import { defineConfig } from "drizzle-kit";

if (process.env.DB_DRIVER && process.env.DB_DRIVER !== "pglite") {
  throw new Error("Drizzle Studio config points to the local PGlite database only.");
}

const dataDirectory = process.env.DB_PGLITE_DIR;

if (!dataDirectory) {
  throw new Error("Set DB_PGLITE_DIR to the local PGlite database directory.");
}

if (dataDirectory.startsWith("memory://")) {
  throw new Error("Drizzle Studio requires the file-backed PGlite database.");
}

export default defineConfig({
  dialect: "postgresql",
  driver: "pglite",
  schema: "./src/lib/db/schema.ts",
  dbCredentials: {
    url: path.resolve(process.cwd(), dataDirectory),
  },
});
