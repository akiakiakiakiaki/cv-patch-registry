import { createAuthPort, defineRoles } from "@mi/auth";
import { getServerSession } from "@mi/next";
import { ensureDatabase } from "@/lib/db/client";
import { getAuth } from "@/lib/auth";

/** user, admin, owner. A stored role outside them gets no access at all. */
const roles = defineRoles();

/**
 * Returns the signed-in user, or null (also for a deactivated account). Route handlers answer null with 401. The one
 * way server components and routes read the user.
 */
export async function requireUser() {
  await ensureDatabase();
  const session = await getServerSession(createAuthPort(await getAuth(), { roles }));
  return session && !session.disabled && roles.isRole(session.user.role) ? session.user : null;
}
