"use client";

import { createMiAuthClient } from "@mi/auth/client";
import { useStore } from "better-auth/react";

// The server renders client components without a browser; there the empty value leaves the address to Better Auth.
const client = createMiAuthClient({ baseURL: typeof window === "undefined" ? "" : window.location.origin });

type SessionState = ReturnType<typeof client.useSession.get>;
type LibrarySession = NonNullable<SessionState["data"]>;

/** The user fields the session carries beyond the library's; neither the library nor `createAuth` types them. */
type AppSession = Omit<LibrarySession, "user"> & {
  user: LibrarySession["user"] & { disabledAt?: Date | null; showNameOnPublicPatches?: boolean };
};

/** The library's client is framework-free: its session is a store, this is the React hook on it. */
function useSession() {
  return useStore(client.useSession) as Omit<SessionState, "data"> & { data: AppSession | null };
}

/** What the app uses of the library's auth client. */
export const authClient = {
  useSession,
  signIn: client.signIn,
  signUp: client.signUp,
  signOut: client.signOut,
  updateUser: client.updateUser,
  changePassword: client.changePassword,
  requestPasswordReset: client.requestPasswordReset,
  resetPassword: client.resetPassword,
  sendVerificationEmail: client.sendVerificationEmail,
  listSessions: client.listSessions,
  revokeSession: client.revokeSession,
  revokeOtherSessions: client.revokeOtherSessions,
};
