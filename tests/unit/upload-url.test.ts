import { describe, expect, it } from "vitest";
import { isValidUploadKey } from "@/lib/storage/upload-url";

const KEY = "00000000-0000-4000-8000-000000000001";

describe("upload file rules", () => {
  it("accepts generated UUID keys with known extensions", () => {
    expect(isValidUploadKey(`${KEY}.svg`)).toBe(true);
    expect(isValidUploadKey(`${KEY}.png`)).toBe(true);
    expect(isValidUploadKey(`${KEY}.jpg`)).toBe(true);
    expect(isValidUploadKey(`${KEY}.mp3`)).toBe(true);
    expect(isValidUploadKey(`${KEY}.m4a`)).toBe(true);
    expect(isValidUploadKey(`${KEY}.mp4`)).toBe(false);
  });

  it("rejects traversal, foreign names and unknown extensions", () => {
    expect(isValidUploadKey("../package.json")).toBe(false);
    expect(isValidUploadKey(`${KEY}.html`)).toBe(false);
    expect(isValidUploadKey("panel.svg")).toBe(false);
  });
});
