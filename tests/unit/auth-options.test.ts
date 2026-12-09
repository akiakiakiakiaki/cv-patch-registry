// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateAuthOptions } from "@mi/auth";

const calls = vi.hoisted(() => ({ options: [] as unknown[], after: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: calls.after }));
// The real factory, observed: what the app hands to it is the point here.
vi.mock("@mi/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mi/auth")>();
  return {
    ...actual,
    createAuth: (options: CreateAuthOptions) => {
      calls.options.push(options);
      return actual.createAuth(options);
    },
  };
});

const SECRET = "test-secret-that-is-long-enough-for-better-auth-0123456789";

async function create(env: Record<string, string> = {}) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  const { getAuth } = await import("@/lib/auth");
  await getAuth();
  return calls.options.at(-1) as CreateAuthOptions;
}

beforeEach(() => {
  calls.options.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DB_PGLITE_DIR", "memory://");
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", "https://registry.example");
  vi.stubEnv("AUTH_REQUIRE_EMAIL_VERIFICATION", "");
  vi.stubEnv("HTTP_CLIENT_IP_HEADER", "x-real-ip");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("how the app creates auth", () => {
  it("hands the app's database, tables, mailer, settings and name to createAuth", async () => {
    const options = await create();
    const { getDatabase } = await import("@/lib/db/client");
    const schema = await import("@/lib/db/auth-schema");
    expect(options.db).toBe((await getDatabase()).db);
    expect(options.tables.user).toBe(schema.user);
    expect(options.tables.rateLimit).toBe(schema.rateLimit);
    expect(options.config).toMatchObject({ secret: SECRET, baseUrl: "https://registry.example" });
    expect(options.appName).toBe("CV Patch Registry");
    expect(options.clientIpHeader).toBe("x-real-ip");
    expect(options.forgotPasswordUrl).toBe("https://registry.example/forgot-password");
  });

  it("sends through the app's mailer", async () => {
    const options = await create();
    const { ConsoleMailProvider } = await import("@mi/mail");
    const send = vi.spyOn(ConsoleMailProvider.prototype, "send").mockResolvedValue(undefined);
    await options.mailer.send({ email: "pia@example.test" }, { subject: "Hi", text: "Hi", html: "<p>Hi</p>" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ subject: "Hi" }), expect.objectContaining({ name: "CV Patch Registry" }));
  });

  it("defers mail tasks with after()", async () => {
    const options = await create();
    const task = async () => undefined;
    options.defer!(task);
    expect(calls.after).toHaveBeenCalledWith(task);
  });

  it("uses the deployment's own address on a Vercel preview, also without BETTER_AUTH_URL", async () => {
    // The database guard accepts only Postgres on Vercel, so the database is opened before Vercel is simulated.
    vi.resetModules();
    await (await import("@/lib/db/client")).getDatabase();
    for (const [name, value] of Object.entries({ VERCEL: "1", VERCEL_ENV: "preview", VERCEL_URL: "branch-abc.vercel.app", BETTER_AUTH_URL: "" })) vi.stubEnv(name, value);
    const { getAuth } = await import("@/lib/auth");
    await getAuth();
    expect((calls.options.at(-1) as CreateAuthOptions).config.baseUrl).toBe("https://branch-abc.vercel.app");
    expect((calls.options.at(-1) as CreateAuthOptions).forgotPasswordUrl).toBe("https://branch-abc.vercel.app/forgot-password");
  });

  it("keeps BETTER_AUTH_URL outside previews", async () => {
    vi.resetModules();
    await (await import("@/lib/db/client")).getDatabase();
    for (const [name, value] of Object.entries({ VERCEL: "1", VERCEL_ENV: "production", VERCEL_URL: "branch-abc.vercel.app" })) vi.stubEnv(name, value);
    const { getAuth } = await import("@/lib/auth");
    await getAuth();
    expect((calls.options.at(-1) as CreateAuthOptions).config.baseUrl).toBe("https://registry.example");
  });

  it("leaves e-mail verification off outside production unless set", async () => {
    expect((await create()).config.requireEmailVerification).toBe(false);
    expect((await create({ AUTH_REQUIRE_EMAIL_VERIFICATION: "true" })).config.requireEmailVerification).toBe(true);
    expect((await create({ NODE_ENV: "production", AUTH_REQUIRE_EMAIL_VERIFICATION: "" })).config.requireEmailVerification).toBe(true);
  });

  it("refuses to start in production without a client address header", async () => {
    await expect(create({ NODE_ENV: "production", HTTP_CLIENT_IP_HEADER: "" })).rejects.toMatchObject({ code: "CONFIG_INVALID" });
  });
});
