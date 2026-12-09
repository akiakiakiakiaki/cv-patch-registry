import { defineRoles } from "@mi/auth";
import { describe, expect, it } from "vitest";
import { hasCapability, isAdminRole, isMemberRole, MEMBER_ROLES, roleForUser, type AppRole, type Capability } from "@/lib/auth/roles";

const MATRIX: Record<AppRole, Record<Capability, boolean>> = {
  guest: { manageSynths: false, importExportPatches: false, adjustBuiltInLayout: false },
  user: { manageSynths: true, importExportPatches: true, adjustBuiltInLayout: false },
  admin: { manageSynths: true, importExportPatches: true, adjustBuiltInLayout: true },
  owner: { manageSynths: true, importExportPatches: true, adjustBuiltInLayout: true },
};

describe("roles", () => {
  it("are user, admin and owner", () => {
    expect([...MEMBER_ROLES]).toEqual(["user", "admin", "owner"]);
    expect(MEMBER_ROLES).toEqual(defineRoles().roles);
    for (const role of MEMBER_ROLES) expect(isMemberRole(role)).toBe(true);
    for (const other of ["guest", "Admin", "", null, undefined, 1]) expect(isMemberRole(other)).toBe(false);
  });

  it("count a missing user or an unknown stored role as a guest", () => {
    for (const role of MEMBER_ROLES) expect(roleForUser({ role })).toBe(role);
    for (const user of [null, undefined, {}, { role: null }, { role: "superuser" }]) expect(roleForUser(user)).toBe("guest");
  });

  it("open the admin area to admins and the owner only", () => {
    expect(["guest", "user", "admin", "owner", "superuser"].filter(isAdminRole)).toEqual(["admin", "owner"]);
  });

  it.each(Object.entries(MATRIX) as [AppRole, Record<Capability, boolean>][])("give %s its capabilities", (role, capabilities) => {
    for (const [capability, allowed] of Object.entries(capabilities)) expect(hasCapability(role, capability as Capability)).toBe(allowed);
  });
});
