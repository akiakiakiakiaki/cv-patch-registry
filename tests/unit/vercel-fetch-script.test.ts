// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const APP_COPY = "scripts/vercel-fetch-submodule.sh";
const LIB_SOURCE = "libs/mi-common-libs/scripts/vercel-fetch-submodule.sh";

describe("Vercel submodule fetch script", () => {
  it("is a byte-identical copy of the library script", () => {
    const copy = readFileSync(resolve(process.cwd(), APP_COPY));
    const source = readFileSync(resolve(process.cwd(), LIB_SOURCE));

    expect(
      copy.equals(source),
      `${APP_COPY} differs from ${LIB_SOURCE}: copy the library script again.`,
    ).toBe(true);
  });
});
