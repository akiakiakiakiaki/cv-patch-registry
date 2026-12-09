// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { PASSWORD_GRANT_TTL_MS, isValidPasswordGrant, issuePasswordGrant } from "@/lib/auth/password-grant";
import { canManageBackups } from "@/lib/domain/policy";

const SECRET = "test-secret";
const NOW = Date.UTC(2026, 10, 28, 12);

describe("backup access", () => {
  it("is for the owner only", () => {
    expect(canManageBackups({ id: "o", role: "owner" })).toBe(true);
    expect(canManageBackups({ id: "a", role: "admin" })).toBe(false);
    expect(canManageBackups({ id: "u", role: "user" })).toBe(false);
    expect(canManageBackups(null)).toBe(false);
  });

  it("grants hold for their account and a short time only", () => {
    const { grant, expiresAt } = issuePasswordGrant("owner", NOW, SECRET);
    expect(expiresAt).toBe(NOW + PASSWORD_GRANT_TTL_MS);
    expect(isValidPasswordGrant(grant, "owner", NOW + PASSWORD_GRANT_TTL_MS - 1, SECRET)).toBe(true);
    expect(isValidPasswordGrant(grant, "owner", NOW + PASSWORD_GRANT_TTL_MS, SECRET)).toBe(false);
    expect(isValidPasswordGrant(grant, "someone-else", NOW, SECRET)).toBe(false);
    expect(isValidPasswordGrant(grant, "owner", NOW, "another-secret")).toBe(false);
  });

  it("cannot be forged or extended", () => {
    const { grant } = issuePasswordGrant("owner", NOW, SECRET);
    const [, signature] = grant.split(".");
    expect(isValidPasswordGrant(`${NOW + 10 * PASSWORD_GRANT_TTL_MS}.${signature}`, "owner", NOW, SECRET)).toBe(false);
    expect(isValidPasswordGrant(`${NOW + PASSWORD_GRANT_TTL_MS}.x`, "owner", NOW, SECRET)).toBe(false);
    for (const broken of [null, "", "abc", "123", ".sig", "NaN.sig"]) {
      expect(isValidPasswordGrant(broken, "owner", NOW, SECRET)).toBe(false);
    }
  });
});

describe("grant secret", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("throws when BETTER_AUTH_SECRET is missing or short, in every NODE_ENV", () => {
    for (const env of ["development", "test", "production"]) {
      vi.stubEnv("NODE_ENV", env);
      vi.stubEnv("BETTER_AUTH_SECRET", "");
      expect(() => issuePasswordGrant("owner", NOW)).toThrow();
      expect(() => isValidPasswordGrant("1.x", "owner", NOW)).toThrow();
      vi.stubEnv("BETTER_AUTH_SECRET", "short-secret");
      expect(() => issuePasswordGrant("owner", NOW)).toThrow();
    }
  });

  it("round-trips with a valid secret from the environment", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
    const { grant } = issuePasswordGrant("owner", NOW);
    expect(isValidPasswordGrant(grant, "owner", NOW)).toBe(true);
    expect(isValidPasswordGrant(grant, "other", NOW)).toBe(false);
  });
});
