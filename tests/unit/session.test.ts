// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireUser } from "@/lib/auth/session";

const current = vi.hoisted(() => ({ session: null as { user: { role?: string; disabledAt?: Date | null } } | null }));
vi.mock("@mi/next", () => ({ getServerSession: async (port: { getSession(headers: Headers): unknown }) => port.getSession(new Headers()) }));
vi.mock("@/lib/db/client", () => ({ ensureDatabase: async () => {} }));
vi.mock("@/lib/auth", () => ({ getAuth: async () => ({ api: { getSession: async () => current.session } }) }));

beforeEach(() => {
  current.session = null;
});

describe("requireUser", () => {
  it("answers null without a session", async () => {
    await expect(requireUser()).resolves.toBeNull();
  });

  it("answers the user of an active account", async () => {
    current.session = { user: { role: "admin", disabledAt: null } };
    await expect(requireUser()).resolves.toBe(current.session.user);
  });

  it("answers null for a deactivated account and for an unknown role", async () => {
    current.session = { user: { role: "owner", disabledAt: new Date() } };
    await expect(requireUser()).resolves.toBeNull();
    current.session = { user: { role: "superuser", disabledAt: null } };
    await expect(requireUser()).resolves.toBeNull();
  });
});
