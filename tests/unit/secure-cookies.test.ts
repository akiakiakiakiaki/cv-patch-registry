import { describe, expect, it } from "vitest";
import { secureCookiesFor } from "@/lib/auth";

describe("secure sign-in cookies", () => {
  it("are used in production over https, and when the address is not known", () => {
    expect(secureCookiesFor("production", "https://patch-registry.example")).toBe(true);
    expect(secureCookiesFor("production", undefined)).toBe(true);
  });

  it("are not used over plain http (browser tests) or in development", () => {
    expect(secureCookiesFor("production", "http://localhost:3100")).toBe(false);
    expect(secureCookiesFor("development", "https://patch-registry.example")).toBe(false);
  });
});
