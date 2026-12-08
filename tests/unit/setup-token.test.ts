import { describe, expect, it } from "vitest";
import { matchesSetupToken, setupTokenState } from "@/lib/setup/setup-token";

const TOKEN = "s3tup-token-with-enough-random-characters-0123456789";

describe("the setup token", () => {
  it("is usable only with enough characters", () => {
    expect(setupTokenState(undefined)).toBe("missing");
    expect(setupTokenState("   ")).toBe("missing");
    expect(setupTokenState("short-token")).toBe("too-short");
    expect(setupTokenState(TOKEN)).toBe("ok");
  });

  it("matches only itself, and never without a usable token", () => {
    expect(matchesSetupToken(TOKEN, TOKEN)).toBe(true);
    expect(matchesSetupToken(` ${TOKEN} `, TOKEN)).toBe(true);
    expect(matchesSetupToken(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(matchesSetupToken("", TOKEN)).toBe(false);
    expect(matchesSetupToken("short-token", "short-token")).toBe(false);
    expect(matchesSetupToken("", undefined)).toBe(false);
  });
});
