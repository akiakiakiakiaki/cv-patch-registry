import {
  ConfigError,
  DEFAULT_PLATFORM_CHECKS,
  MemoryStorageProvider,
  STORAGE_PROVIDERS,
  SupabaseStorageProvider,
  readLocalStorageConfig,
  readStorageConfig,
  readSupabaseStorageConfig,
  type StorageConfig,
  type StorageProvider,
} from "@mi/storage";
import { AppLocalStorage } from "@/lib/storage/app-local-storage";
import { UPLOAD_CONTENT_TYPES } from "@/lib/storage/content-types";

let instance: StorageProvider | undefined;

/**
 * The library's `createStorage` with the app's upload types. `createStorage` cannot pass `contentTypes` to its
 * adapters (v0.1.0), so the same steps are done here: platform checks first, then the chosen adapter.
 */
function createAppStorage(config: StorageConfig): StorageProvider {
  for (const check of DEFAULT_PLATFORM_CHECKS) check(config);
  // Never fall back to the library's in-memory default: uploads would be lost on restart.
  if (!config.explicit) {
    throw new ConfigError("CONFIG_MISSING", "STORAGE_PROVIDER", `one of ${STORAGE_PROVIDERS.join(", ")}`);
  }
  const contentTypes = UPLOAD_CONTENT_TYPES;
  switch (config.provider) {
    case "memory":
      return new MemoryStorageProvider({ contentTypes });
    case "local":
      return new AppLocalStorage(readLocalStorageConfig(config.env));
    case "supabase":
      return new SupabaseStorageProvider({ ...readSupabaseStorageConfig(config.env, { nodeEnv: config.nodeEnv }), contentTypes });
  }
}

/** The active server-side upload provider, chosen by STORAGE_PROVIDER. */
export function getStorage(): StorageProvider {
  instance ??= createAppStorage(readStorageConfig());
  return instance;
}

/** Builds an asset URL through the configured provider while keeping storage keys provider-neutral. */
export function storagePublicUrl(storageKey: string): string {
  return getStorage().publicUrl(storageKey);
}
