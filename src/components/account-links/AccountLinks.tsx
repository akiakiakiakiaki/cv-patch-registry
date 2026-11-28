"use client";

import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import NextLink from "next/link";
import { UserMenu } from "@/components/account-links/UserMenu";
import { authClient } from "@/lib/auth/client";
import { isAdminRole, roleForUser } from "@/lib/auth/roles";
import { confirmLeave } from "@/lib/navigation/leave-guard";
import { useI18n } from "@/i18n/provider";

/** Explore and account navigation: sign-in links, or the signed-in user's menu (with admin and settings). */
export function AccountLinks() {
  const { t } = useI18n();
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return null;
  const role = roleForUser(session?.user);

  async function signOut() {
    // Unsaved work (e.g. in the synth editor) is asked about first; staying cancels the sign-out.
    if (!(await confirmLeave())) return;
    await authClient.signOut();
    window.location.assign("/");
  }

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      <Button color="inherit" size="small" component={NextLink} href="/explore">
        {t("auth.explore")}
      </Button>
      {session ? (
        <UserMenu name={session.user.name} image={session.user.image ?? null} showAdmin={isAdminRole(role)} onSignOut={() => void signOut()} />
      ) : (
        <>
          <Button color="inherit" size="small" component={NextLink} href="/login">
            {t("auth.login")}
          </Button>
          <Button color="inherit" size="small" component={NextLink} href="/register">
            {t("auth.register")}
          </Button>
        </>
      )}
    </Stack>
  );
}
