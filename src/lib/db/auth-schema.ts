// Better Auth tables (user, session, account, verification, rateLimit) from the shared library, plus the app's
// own user columns. The export names must stay: Better Auth's Drizzle adapter looks tables up by them.
import { defineAuthTables } from "@mi/auth/schema";
import { boolean, timestamp } from "drizzle-orm/pg-core";

export const { user, session, account, verification, rateLimit, userRelations, sessionRelations, accountRelations } =
  defineAuthTables({
    extraUserColumns: {
      /**
       * Set when an admin deleted the account for good. What others still use (public patches, synths) keeps
       * pointing at this row; everything personal in it is cleared (see deleteUserForGood).
       */
      deletedAt: timestamp("deletedAt"),
      /** Privacy setting: false hides name and picture next to the account's public patches (see Explore). */
      showNameOnPublicPatches: boolean("showNameOnPublicPatches").notNull().default(true),
    },
  });
