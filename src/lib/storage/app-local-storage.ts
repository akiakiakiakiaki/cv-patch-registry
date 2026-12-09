import { LocalFsStorageProvider, type LocalStorageConfig, type UploadTarget } from "@mi/storage";
import { UPLOAD_CONTENT_TYPES } from "@/lib/storage/content-types";

/**
 * The library's local file storage with the app's upload types. The library has no upload target for local files;
 * here the browser uploads through the app (see the admin backup file route).
 */
export class AppLocalStorage extends LocalFsStorageProvider {
  constructor(config: { dir: string; publicUrlPrefix?: LocalStorageConfig["publicUrlPrefix"] }) {
    super({ ...config, contentTypes: UPLOAD_CONTENT_TYPES });
  }

  override async uploadTarget(key: string): Promise<UploadTarget> {
    this.publicUrl(key); // rejects invalid keys
    return { url: `/api/admin/backup/files/${encodeURIComponent(key)}`, method: "PUT", headers: {} };
  }
}
