import type { DEFAULT_ROLES } from "@mi/auth";

/**
 * "owner" is the super admin: every admin right, and the only role that may change roles. It cannot be deactivated
 * or changed in the app; it is assigned with `npm run db:set-role`.
 */
/**
 * The library's default roles (`defineRoles`), named again because this module also runs in the browser, where
 * importing `@mi/auth` would bundle the auth server. The type breaks the build if the library's list differs.
 * `guest` and the capabilities are the app's own.
 */
export const MEMBER_ROLES: typeof DEFAULT_ROLES = ["user", "admin", "owner"];

export type MemberRole = (typeof MEMBER_ROLES)[number];
export type AppRole = "guest" | MemberRole;
export type Capability = "manageSynths" | "importExportPatches" | "adjustBuiltInLayout";

const roleCapabilities: Record<AppRole, Record<Capability, boolean>> = {
  guest: {
    manageSynths: false,
    importExportPatches: false,
    adjustBuiltInLayout: false,
  },
  user: {
    manageSynths: true,
    importExportPatches: true,
    adjustBuiltInLayout: false,
  },
  admin: {
    manageSynths: true,
    importExportPatches: true,
    adjustBuiltInLayout: true,
  },
  owner: {
    manageSynths: true,
    importExportPatches: true,
    adjustBuiltInLayout: true,
  },
};

/** Admins and the owner: may use the admin area. */
export function isAdminRole(role: unknown): boolean {
  return role === "admin" || role === "owner";
}

export function isMemberRole(value: unknown): value is MemberRole {
  return (MEMBER_ROLES as readonly unknown[]).includes(value);
}

export function roleForUser(user: { role?: unknown } | null | undefined): AppRole {
  if (!user) return "guest";
  return isMemberRole(user.role) ? user.role : "guest";
}

export function hasCapability(role: AppRole, capability: Capability): boolean {
  return roleCapabilities[role][capability];
}
