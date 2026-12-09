import "@testing-library/jest-dom/vitest";
import { tmpdir } from "node:os";
import path from "node:path";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";
import { toHaveNoViolations } from "jest-axe";

expect.extend(toHaveNoViolations);

// Storage has no default; tests always use a throw-away local directory, never a configured service.
process.env.STORAGE_PROVIDER = "local";
process.env.STORAGE_LOCAL_DIR = path.join(tmpdir(), "patch-registry-test-uploads");

afterEach(() => {
  cleanup();
});
