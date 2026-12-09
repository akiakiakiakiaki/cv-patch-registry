// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const TOKEN = "s3tup-token-with-enough-random-characters-0123456789";

beforeAll(async () => {
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DB_PGLITE_DIR", "memory://");
  vi.stubEnv("SETUP_TOKEN", TOKEN);
  const { serverDatabase } = await import("@/lib/db/server");
  await serverDatabase();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

async function tryToken(token: string, headers: Record<string, string>) {
  const { POST } = await import("@/app/api/setup/token/route");
  return POST(new Request("http://localhost:3000/api/setup/token", { method: "POST", headers, body: JSON.stringify({ token }) }));
}

describe("setup token lockout per client", () => {
  it("counts by the configured header, so a changing x-forwarded-for does not escape it", async () => {
    vi.stubEnv("HTTP_CLIENT_IP_HEADER", "x-real-ip");
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await tryToken("wrong", { "x-real-ip": "203.0.113.7", "x-forwarded-for": `198.51.100.${attempt}` });
    }
    expect((await tryToken(TOKEN, { "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.99" })).status).toBe(429);
    expect((await tryToken(TOKEN, { "x-real-ip": "203.0.113.8" })).status).toBe(200);
  });

  it("still works without a configured header, counting all requests together", async () => {
    vi.stubEnv("HTTP_CLIENT_IP_HEADER", "");
    expect((await tryToken(TOKEN, { "x-real-ip": "203.0.113.7" })).status).toBe(200);
  });
});
