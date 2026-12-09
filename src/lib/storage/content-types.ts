import { DEFAULT_CONTENT_TYPES, UPLOAD_SECURITY_HEADERS, uploadResponseHeaders, type ContentTypes } from "@mi/storage";

/** What the app stores: the library's types plus its own. SVG files are sanitized before they get here. */
export const UPLOAD_CONTENT_TYPES: ContentTypes = Object.freeze({
  ...DEFAULT_CONTENT_TYPES,
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
});

/**
 * Headers for serving a stored upload: the library's per-type headers, plus nosniff and the sandboxing CSP for
 * every file (the library alone sends the CSP for SVG only).
 */
export function uploadServingHeaders(key: string): Record<string, string> {
  return {
    ...uploadResponseHeaders(key, UPLOAD_CONTENT_TYPES),
    ...Object.fromEntries(UPLOAD_SECURITY_HEADERS.map((header) => [header.key, header.value])),
  };
}
