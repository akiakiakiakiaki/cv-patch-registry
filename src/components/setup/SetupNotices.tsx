"use client";

import NextLink from "next/link";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { AuthCard } from "@/components/auth-forms/AuthCard";
import { useI18n } from "@/i18n/provider";
import { SETUP_TOKEN_MIN_LENGTH } from "@/lib/setup/setup-token-rules";

/** Instead of sign-in and registration while the instance has no account yet. */
export function SetupPending() {
  const { t } = useI18n();
  return (
    <AuthCard title={t("setup.pendingTitle")}>
      <Typography sx={{ mb: 2 }}>{t("setup.pending")}</Typography>
      <Link component={NextLink} href="/setup" variant="body2">
        {t("setup.goToSetup")}
      </Link>
    </AuthCard>
  );
}

/** The setup page while SETUP_TOKEN is missing or too short: what the operator has to set. */
export function SetupTokenMissing({ state }: { state: "missing-token" | "short-token" }) {
  const { t } = useI18n();
  return (
    <AuthCard title={t("setup.missingTitle")}>
      <Typography>{t(state === "short-token" ? "setup.shortToken" : "setup.missingToken", { min: SETUP_TOKEN_MIN_LENGTH })}</Typography>
    </AuthCard>
  );
}
