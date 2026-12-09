// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { invalidJsonResponse } from "@/lib/http/patch-responses";
import { clientAddress, rejectCrossOriginMutation, tooLargeResponse } from "@/lib/http/request-guards";
import { readBodyLimited, readJsonLimited } from "@mi/http";

const post = (headers: Record<string, string> = {}, body?: string) =>
  new Request("https://app.example/api/patches", { method: "POST", headers, body });

describe("rejectCrossOriginMutation", () => {
  it("lets same-origin requests and requests without an Origin pass", () => {
    expect(rejectCrossOriginMutation(post({ origin: "https://app.example" }))).toBeNull();
    expect(rejectCrossOriginMutation(post())).toBeNull();
  });

  it("answers cross-origin and opaque origins with 403 forbidden", async () => {
    for (const origin of ["https://attacker.example", "null"]) {
      const response = rejectCrossOriginMutation(post({ origin }));
      expect(response?.status).toBe(403);
      await expect(response?.json()).resolves.toEqual({ error: "forbidden" });
    }
  });
});

describe("library body reads with the app's answers", () => {
  it("keeps the JSON bodies for a body over the limit and for invalid JSON", async () => {
    const tooLarge = await readJsonLimited(post({}, JSON.stringify({ name: "A much longer patch name" })), 10);
    const invalid = await readJsonLimited(post({}, "{invalid"), 100);
    if (tooLarge.ok || invalid.ok) throw new Error("expected both reads to fail");

    const tooLargeAnswer = invalidJsonResponse(tooLarge.reason);
    expect(tooLargeAnswer.status).toBe(413);
    await expect(tooLargeAnswer.json()).resolves.toEqual({ error: "payload-too-large" });
    const invalidAnswer = invalidJsonResponse(invalid.reason);
    expect(invalidAnswer.status).toBe(422);
    await expect(invalidAnswer.json()).resolves.toEqual({ error: "invalid" });
  });

  it("keeps the upload answer for a file over the limit", async () => {
    await expect(readBodyLimited(post({}, "0123456789"), 4)).resolves.toBeNull();
    const response = tooLargeResponse();
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ error: "too-large" });
  });
});

describe("clientAddress", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the configured header only and ignores a forged x-forwarded-for", () => {
    vi.stubEnv("HTTP_CLIENT_IP_HEADER", "x-real-ip");
    expect(clientAddress(post({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.2" }))).toBe("203.0.113.7");
    expect(clientAddress(post({ "x-forwarded-for": "198.51.100.2" }))).toBe("unknown");
  });

  it("is unknown when no header is configured", () => {
    vi.stubEnv("HTTP_CLIENT_IP_HEADER", "");
    expect(clientAddress(post({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.2" }))).toBe("unknown");
  });

  it("is unknown with the opt-out value none, even if a client sends a header of that name", () => {
    vi.stubEnv("HTTP_CLIENT_IP_HEADER", "None");
    expect(clientAddress(post({ none: "203.0.113.7" }))).toBe("unknown");
  });
});
