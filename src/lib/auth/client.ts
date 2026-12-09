"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { MEMBER_ROLES } from "./roles";

export const authClient = createAuthClient({
  // The user fields the session carries beyond Better Auth's own. `createAuth` does not type plugin fields, so they
  // are named here.
  plugins: [
    inferAdditionalFields({
      user: {
        role: { type: [...MEMBER_ROLES], required: false, input: false },
        disabledAt: { type: "date", required: false, input: false },
        showNameOnPublicPatches: { type: "boolean", required: false, input: false },
      },
    }),
  ],
});
