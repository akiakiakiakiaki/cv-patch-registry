import { getAuth } from "@/lib/auth";
import type { CreateOwnerAccount } from "@/lib/setup/setup-service";

/**
 * The owner's account, made the way Better Auth's sign-up makes one (hashed password as a credential account), but
 * past the sign-up route, which is closed until an account exists. The address counts as verified: whoever has the
 * setup token runs the instance, and mail may not be set up yet.
 */
export const createOwnerAccount: CreateOwnerAccount = async ({ name, email, password }) => {
  const context = await (await getAuth()).$context;
  const hash = await context.password.hash(password);
  const created = await context.internalAdapter.createUser({ name, email, emailVerified: true, role: "owner" }, { method: "email-password" });
  await context.internalAdapter.linkAccount({ userId: created.id, providerId: "credential", accountId: created.id, password: hash });
  return { id: created.id };
};
