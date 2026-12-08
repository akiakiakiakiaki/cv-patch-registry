import type { Database } from "@/lib/db/client";
import { user } from "@/lib/db/schema";

/**
 * Gives a fresh test database its owner, as the first-run setup would: until an account exists nobody may register
 * (see setup-service), and tests of registration start after that.
 */
export async function setUpInstance(db: Database): Promise<void> {
  await db.insert(user).values({ id: "instance-owner", name: "Instance Owner", email: "owner@instance.test", emailVerified: true, role: "owner" }).onConflictDoNothing();
}
