import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The library's packages install their own copy of Next.js; the app's build resolves one, and so do the tests
    // (otherwise a mock of `next/headers` misses what @mi/next imports).
    dedupe: ["next"],
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", ".next"],
    restoreMocks: true,
    clearMocks: true,
    // Database tests start a fresh PGlite instance; under the full parallel suite that can exceed the 5 s default.
    testTimeout: 15_000,
  },
});
