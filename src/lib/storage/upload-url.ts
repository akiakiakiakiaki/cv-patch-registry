/** Client-safe: no Node imports. Used by components to tell uploaded panels from bundled assets. */
export const UPLOAD_URL_PREFIX = "/assets/uploads";

const UPLOAD_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(svg|png|jpg|mp3|m4a)$/;

export function isValidUploadKey(key: string): boolean {
  return UPLOAD_KEY_PATTERN.test(key);
}

export function isUploadedAssetUrl(src: string): boolean {
  if (src.startsWith(`${UPLOAD_URL_PREFIX}/`)) return true;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && url.pathname.includes("/storage/v1/object/public/");
  } catch {
    return false;
  }
}
