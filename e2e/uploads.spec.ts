import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "./test";

/** The directory of STORAGE_LOCAL_DIR in playwright.config.ts. */
const UPLOADS = path.join(process.cwd(), "public", "assets", "uploads");

/** Silent audio: MPEG-1 layer III frames of zeros, and a 0.3 s AAC file made with ffmpeg. */
const MP3 = Buffer.concat(Array.from({ length: 20 }, () => Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(413)])));
const M4A = Buffer.from(
  "AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAAt5tb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAB9AAAAJYAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAA" +
  "AAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACLXRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAA" +
  "AAAJYAAAAAAAAAAAAAAAAQEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAA" +
  "CWAAAAQAAAEAAAAAAaVtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAB9AAAAQAFXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFu" +
  "ZGxlcgAAAAFQbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAEUc3RibAAAAGpzdHNkAAAAAAAAAAEA" +
  "AABabXA0YQAAAAAAAAABAAAAAAAAAAAAAQAQAAAAAB9AAAAAAAA2ZXNkcwAAAAADgICAJQABAASAgIAXQBUAAAAAAB9AAAACAwWAgIAFFYhW5QAGgICAAQIA" +
  "AAAYc3R0cwAAAAAAAAABAAAABAAABAAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAQAAAABAAAAJHN0c3oAAAAAAAAAAAAAAAQAAAAVAAAABAAAAAQAAAAEAAAA" +
  "FHN0Y28AAAAAAAAAAQAAAwoAAAAac2dwZAEAAAByb2xsAAAAAgAAAAH//wAAABxzYmdwAAAAAHJvbGwAAAABAAAABAAAAAEAAAA9dWR0YQAAADVtZXRhAAAA" +
  "AAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAAhpbHN0AAAACGZyZWUAAAApbWRhdN4CAExhdmM2My4yNC4xMDAAAABADgAAIAcAACAHAAAg" +
  "Bw==",
  "base64",
);

for (const [extension, bytes] of [["mp3", MP3], ["m4a", M4A]] as const) {
  test(`a locally stored ${extension} sample plays although it is served as an attachment`, async ({ page, browserName }) => {
    // Older than the attachment header: WebKit needs byte ranges for audio and the local upload route sends none.
    test.skip(browserName === "webkit", "local upload route has no byte ranges (inbox.md, T-008)");
    // A file of its own, added after the build so that the app's route serves it; removed again below.
    const key = `${randomUUID()}.${extension}`;
    mkdirSync(UPLOADS, { recursive: true });
    writeFileSync(path.join(UPLOADS, key), bytes);
    try {
      const response = await page.request.get(`/assets/uploads/${key}`);
      expect(response.headers()).toMatchObject({
        "content-disposition": `attachment; filename="${key}"`,
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      });

      await page.goto("/");
      const outcome = await page.evaluate(async (url) => {
        const audio = new Audio(url);
        audio.muted = true;
        const ended = new Promise<string>((resolve) => {
          audio.addEventListener("ended", () => resolve("ended"));
          audio.addEventListener("error", () => resolve(`error ${audio.error?.code}`));
        });
        await audio.play();
        return ended;
      }, `/assets/uploads/${key}`);
      expect(outcome).toBe("ended");
    } finally {
      rmSync(path.join(UPLOADS, key), { force: true });
    }
  });
}
