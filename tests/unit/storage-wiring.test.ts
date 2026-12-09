// @vitest-environment node
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_CONTENT_TYPES, UPLOAD_SECURITY_HEADERS } from "@mi/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/assets/uploads/[key]/route";
import { UPLOAD_CONTENT_TYPES, uploadServingHeaders } from "@/lib/storage/content-types";

const CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
const APP_TYPES = [
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["mp3", "audio/mpeg"],
  ["m4a", "audio/mp4"],
] as const;

let root: string;

/** The wiring caches its provider, so every case loads a fresh copy. */
async function freshWiring(env: Record<string, string>) {
  for (const name of ["STORAGE_PROVIDER", "STORAGE_LOCAL_DIR", "STORAGE_PUBLIC_URL_PREFIX", "VERCEL", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_STORAGE_BUCKET", "SUPABASE_SERVICE_ROLE_KEY"]) {
    vi.stubEnv(name, env[name] ?? "");
  }
  vi.resetModules();
  return import("@/lib/storage");
}

const local = () => ({ STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: root });
const supabase = { STORAGE_PROVIDER: "supabase", SUPABASE_URL: "https://project.example.test", SUPABASE_STORAGE_BUCKET: "patch-assets", SUPABASE_SECRET_KEY: "sb_secret_test" };

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "storage-wiring-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(root, { recursive: true, force: true });
});

describe("storage configuration", () => {
  it.each([
    ["no provider is chosen", {}, "CONFIG_MISSING"],
    ["the provider is unknown", { STORAGE_PROVIDER: "s3" }, "CONFIG_INVALID"],
    ["local has no directory", { STORAGE_PROVIDER: "local" }, "CONFIG_MISSING"],
    ["local is used on Vercel", { STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: "x", VERCEL: "1" }, "STORAGE_UNSUPPORTED_PLATFORM"],
    ["Vercel has no provider", { VERCEL: "1" }, "STORAGE_UNSUPPORTED_PLATFORM"],
    ["only the old Supabase key name is set", { ...supabase, SUPABASE_SECRET_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "old" }, "CONFIG_MISSING"],
  ])("fails when %s", async (_name, env, code) => {
    const { getStorage } = await freshWiring(env);
    expect(() => getStorage()).toThrow(expect.objectContaining({ code }));
  });
});

describe("upload content types", () => {
  it("are the library's defaults plus svg, mp3 and m4a", () => {
    expect(UPLOAD_CONTENT_TYPES).toEqual({ ...DEFAULT_CONTENT_TYPES, svg: "image/svg+xml", mp3: "audio/mpeg", m4a: "audio/mp4" });
  });

  it.each(["local", "memory"])("are all accepted by %s storage", async (provider) => {
    const { getStorage } = await freshWiring({ ...local(), STORAGE_PROVIDER: provider });
    for (const [extension] of APP_TYPES) {
      const key = await getStorage().put(new Uint8Array([1, 2]), extension);
      expect(key).toMatch(new RegExp(`^[0-9a-f-]{36}\\.${extension}$`));
      expect(await getStorage().read(key)).toEqual(new Uint8Array([1, 2]));
    }
    await expect(getStorage().put(new Uint8Array([1]), "html")).rejects.toMatchObject({ code: "INVALID_EXTENSION" });
  });

  it("are sent to Supabase with each upload", async () => {
    const fetched = vi.fn<typeof fetch>(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetched);
    const { getStorage } = await freshWiring(supabase);
    expect(getStorage().constructor.name).toBe("SupabaseStorageProvider");
    for (const [extension, type] of APP_TYPES) {
      await getStorage().put(new Uint8Array([1]), extension);
      expect(fetched.mock.lastCall?.[1]?.headers).toMatchObject({ "Content-Type": type, apikey: "sb_secret_test" });
    }
  });
});

describe("existing storage keys", () => {
  const key = `${randomUUID()}.m4a`;

  it("resolve to the same local file and URL", async () => {
    writeFileSync(path.join(root, key), Buffer.from([7]));
    const { getStorage, storagePublicUrl } = await freshWiring(local());
    expect(storagePublicUrl(key)).toBe(`/assets/uploads/${key}`);
    expect(await getStorage().read(key)).toEqual(new Uint8Array([7]));
  });

  it("resolve to the same Supabase URL", async () => {
    const { storagePublicUrl } = await freshWiring(supabase);
    expect(storagePublicUrl(key)).toBe(`https://project.example.test/storage/v1/object/public/patch-assets/${key}`);
  });

  it("can be restored under their key, uploaded through the app locally", async () => {
    const { getStorage } = await freshWiring(local());
    await getStorage().putAt(key, new Uint8Array([8]));
    expect(readFileSync(path.join(root, key))).toEqual(Buffer.from([8]));
    expect(await getStorage().uploadTarget(key)).toEqual({ url: `/api/admin/backup/files/${key}`, method: "PUT", headers: {} });
    await expect(getStorage().uploadTarget("../escape.png")).rejects.toMatchObject({ code: "INVALID_KEY" });
  });
});

describe("upload response headers", () => {
  it.each(APP_TYPES)("for %s carry nosniff, the sandboxing CSP and the type", (extension, type) => {
    const key = `${randomUUID()}.${extension}`;
    expect(uploadServingHeaders(key)).toEqual({
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": CSP,
      ...(type.startsWith("audio/") ? { "Content-Disposition": `attachment; filename="${key}"` } : {}),
    });
  });

  it("match the header rule of next.config.mjs", () => {
    const configured = JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/storage/upload-security-headers.json"), "utf8"));
    expect(configured).toEqual(UPLOAD_SECURITY_HEADERS);
  });

  it("are sent by the local upload route", async () => {
    await freshWiring(local());
    const { GET: freshGet } = await import("@/app/assets/uploads/[key]/route");
    const key = `${randomUUID()}.mp3`;
    writeFileSync(path.join(root, key), Buffer.from([1]));
    const response = await freshGet(new Request("http://localhost"), { params: Promise.resolve({ key }) });
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "audio/mpeg",
      "content-security-policy": CSP,
      "x-content-type-options": "nosniff",
      "content-disposition": `attachment; filename="${key}"`,
      "cache-control": "public, max-age=31536000, immutable",
    });
  });

  it("answers 404 for missing files and invalid keys", async () => {
    for (const key of [`${randomUUID()}.png`, "../package.json"]) {
      const response = await GET(new Request("http://localhost"), { params: Promise.resolve({ key }) });
      expect(response.status).toBe(404);
    }
  });
});

describe("storage variable names", () => {
  it.each(["scripts/migrate-local-uploads-to-supabase.mjs", "playwright.config.ts", ".env.example"])("%s uses no old name", (file) => {
    expect(readFileSync(path.join(process.cwd(), file), "utf8")).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it.each(["playwright.config.ts", ".env.example"])("%s names the local directory", (file) => {
    expect(readFileSync(path.join(process.cwd(), file), "utf8")).toContain("STORAGE_LOCAL_DIR");
  });
});
