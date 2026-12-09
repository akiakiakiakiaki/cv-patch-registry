"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { getAuth } from "@/lib/auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<Awaited<ReturnType<typeof getAuth>>>()],
});
