import type { ActivityItem } from "@/lib/activity/activity-log";
import type { BackupManifest, BackupTables } from "@/lib/backup/backup-format";
import type { PatchData, PatchRecord } from "@/lib/domain/types";
import type { UploadTarget } from "@/lib/storage/storage-provider";
import type { TagEntry } from "@/lib/domain/tags";
import type { PatchState, PatchView } from "@/lib/patches/patch-service";
import type { SynthView } from "@/lib/synths/synth-service";

/**
 * The browser's one way to call the app's API: paths, encoding, caching and error bodies live here.
 * Every call resolves (never rejects); `status` 0 means the request did not reach the server.
 */
export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error?: string; body: Record<string, unknown> };

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON. */
  json?: unknown;
  /** Sent as is (file uploads). */
  body?: BodyInit;
  /** Extra request headers, e.g. the backup grant. */
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const segment = encodeURIComponent;

/** The header protected routes read the grant of a recent password check from (PASSWORD_GRANT_HEADER). */
const passwordGrant = (grant: string) => ({ "x-password-grant": grant });

/** Dispatched on window when the API refuses the session (401), e.g. because an admin deactivated the account. */
export const UNAUTHORIZED_EVENT = "patch-sheet:unauthorized";

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  // Reads always ask the server: libraries and synths change while the page is open.
  const init: RequestInit =
    method === "GET" ? { cache: "no-store" } : { method };
  if (options.json !== undefined) {
    init.body = JSON.stringify(options.json);
  } else if (options.body !== undefined) {
    init.body = options.body;
  }
  const headers = { ...(options.json !== undefined ? { "content-type": "application/json" } : {}), ...options.headers };
  if (Object.keys(headers).length) init.headers = headers;
  if (options.signal) init.signal = options.signal;
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { ok: false, status: 0, body: {} };
  }
  if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  const body: unknown = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true, status: response.status, data: body as T };
  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  return { ok: false, status: response.status, error: typeof record.error === "string" ? record.error : undefined, body: record };
}

export interface SynthCatalogItem {
  slug: string;
  displayName: string;
  isBuiltIn: boolean;
  /** False while the synth awaits an admin's approval (only its owner and admins see it then). */
  approved: boolean;
}

export interface SynthRevisionInput {
  displayName: string;
  slug: string;
  manufacturer: string;
  controls: unknown[];
  categories?: unknown[];
  expectedRevision?: number;
  panelAssetId?: string;
}

export interface UploadedPanel {
  id: string;
  url: string;
  width: number;
  height: number;
}

export type StoredSample = NonNullable<PatchView["sample"]>;

type NewPatch = Pick<PatchRecord, "id" | "name"> & { synthSlug: string; data: PatchData };
type ImportedPatch = Pick<PatchRecord, "id" | "name" | "data">;

export const api = {
  synths: {
    list: () => request<{ synths: SynthCatalogItem[] }>("/api/synths"),
    get: (slug: string) => request<SynthView>(`/api/synths/${segment(slug)}`),
    create: (input: SynthRevisionInput) => request<{ slug: string }>("/api/synths", { method: "POST", json: input }),
    /** The editor was opened (for the activity log). */
    startEditing: (slug: string) => request<unknown>(`/api/synths/${segment(slug)}/editing`, { method: "POST" }),
    saveRevision: (slug: string, input: SynthRevisionInput) =>
      request<{ revision?: number }>(`/api/synths/${segment(slug)}/revisions`, { method: "POST", json: input }),
    remove: (slug: string) => request<unknown>(`/api/synths/${segment(slug)}`, { method: "DELETE" }),
  },
  patches: {
    listStates: (synthSlug: string) => request<{ patches: PatchState[] }>(`/api/patches?synth=${segment(synthSlug)}`),
    get: (id: string) => request<PatchView>(`/api/patches/${segment(id)}`),
    create: (patch: NewPatch) => request<{ revision: number }>("/api/patches", { method: "POST", json: patch }),
    update: (id: string, changes: Record<string, unknown>) =>
      request<{ revision: number }>(`/api/patches/${segment(id)}`, { method: "PATCH", json: changes }),
    remove: (id: string) => request<unknown>(`/api/patches/${segment(id)}`, { method: "DELETE" }),
    import: (synthSlug: string, patches: readonly ImportedPatch[]) =>
      request<unknown>("/api/patches/import", { method: "POST", json: { synthSlug, patches } }),
    uploadSample: (id: string, file: File, meta: Record<string, string>) =>
      request<{ sample?: StoredSample }>(`/api/patches/${segment(id)}/sample?${new URLSearchParams(meta).toString()}`, {
        method: "POST",
        body: file,
      }),
  },
  account: {
    /** Asks for the own account to be deleted; deactivates it right away. 502 "mail-failed" changes nothing. */
    /** The password again before protected actions; answers the grant they need (see password-grant). */
    confirmPassword: (password: string) => request<{ grant: string; expiresAt: number }>("/api/account/confirm-password", { method: "POST", json: { password } }),
    requestDeletion: () => request<unknown>("/api/account/deletion-request", { method: "POST" }),
    /** Whether a display name is free (the own current one counts as free); asked while typing. */
    nameAvailable: (name: string, signal?: AbortSignal) =>
      request<{ available: boolean; reason?: "invalid" }>(`/api/account/name-available?${new URLSearchParams({ name }).toString()}`, { signal }),
    /** The cropped square picture (see AvatarCropDialog); answers the new image path. */
    uploadAvatar: (picture: Blob) => request<{ image: string }>("/api/account/avatar", { method: "POST", body: picture }),
    removeAvatar: () => request<unknown>("/api/account/avatar", { method: "DELETE" }),
    setPrivacy: (settings: { showNameOnPublicPatches: boolean }) =>
      request<{ showNameOnPublicPatches: boolean }>("/api/account/privacy", { method: "PATCH", json: settings }),
  },
  /** The first-run setup (see setup-service): only while the instance has no account. */
  setup: {
    checkToken: (token: string) => request<{ ok: true }>("/api/setup/token", { method: "POST", json: { token } }),
    /** Creates the owner, optionally with the starter pack, and signs them in (`signedIn` false: sign in by hand). */
    createOwner: (input: { token: string; name: string; email: string; password: string; starterPack: boolean }) =>
      request<{ ok: true; signedIn: boolean; starterPack: "none" | "installed" | "failed" }>("/api/setup", { method: "POST", json: input }),
  },
  admin: {
    /** The owner's activity log (see listActivity), newest first; `before` and `beforeId` (the last entry shown) load older ones. */
    activity: (filter: { category?: string; actor?: string; before?: string; beforeId?: string }) =>
      request<{ items: ActivityItem[] }>(`/api/admin/activity?${new URLSearchParams(Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString()}`),
    setSynthApproval: (slug: string, approved: boolean) =>
      request<{ ok: true; approved: boolean }>(`/api/admin/synths/${segment(slug)}`, { method: "PATCH", json: { approved } }),
    /** Soft delete (restorable) or restore. */
    setSynthDeleted: (slug: string, deleted: boolean) =>
      request<{ ok: true; deleted: boolean }>(`/api/admin/synths/${segment(slug)}`, { method: "PATCH", json: { deleted } }),
    /** Removes a soft-deleted synth for good. */
    purgeSynth: (slug: string) => request<unknown>(`/api/admin/synths/${segment(slug)}`, { method: "DELETE" }),
    /** One change per call: { active } | { emailVerified } | { role }; answers the applied change. */
    /** A role change needs the grant of a recent password check. */
    changeUser: <Change extends { active: boolean } | { emailVerified: boolean } | { role: "user" | "admin" }>(id: string, change: Change, grant?: string) =>
      request<Change>(`/api/admin/users/${segment(id)}`, { method: "PATCH", json: change, headers: grant ? passwordGrant(grant) : undefined }),
    /**
     * Deletes a deactivated account for good, after mailing the user their data; 502 "mail-failed" deletes nothing.
     * Needs the grant of a recent password check.
     */
    deleteUser: (id: string, grant: string) =>
      request<unknown>(`/api/admin/users/${segment(id)}`, { method: "DELETE", headers: passwordGrant(grant) }),
    /** The database part of a backup and where to fetch each file (see the backup admin section). */
    backupData: (grant: string) =>
      request<{ manifest: BackupManifest; tables: BackupTables; fileUrls: Record<string, string> }>("/api/admin/backup", { headers: passwordGrant(grant) }),
    backupUploadTargets: (keys: readonly string[], grant: string) =>
      request<{ targets: Record<string, UploadTarget> }>("/api/admin/backup/upload-targets", { method: "POST", json: { keys }, headers: passwordGrant(grant) }),
    restoreBackup: (backup: { manifest: BackupManifest; tables: BackupTables }, grant: string) =>
      request<{ ok: true }>("/api/admin/backup/restore", { method: "POST", json: backup, headers: passwordGrant(grant) }),
    reduceRevisions: (slug: string) => request<{ ok: true; removed: number }>(`/api/admin/synths/${segment(slug)}/revisions`, { method: "DELETE" }),
  },
  tags: {
    suggest: (query: string, signal?: AbortSignal) => request<{ tags?: TagEntry[] }>(`/api/tags?q=${segment(query)}`, { signal }),
  },
  instruments: {
    /** Raw layout JSON of a built-in instrument; decoding belongs to the instrument layout adapter. */
    getLayout: (id: string) => request<unknown>(`/api/instruments/${segment(id)}/layout`),
    saveLayout: (id: string, layout: unknown) => request<unknown>(`/api/instruments/${segment(id)}/layout`, { method: "PUT", json: layout }),
  },
  assets: {
    uploadPanel: (file: File) => request<{ panel?: UploadedPanel }>("/api/assets?kind=panel", { method: "POST", body: file }),
  },
};
