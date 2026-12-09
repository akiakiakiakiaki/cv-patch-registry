"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "@mui/material/Link";
import NextLink from "next/link";
import { authClient } from "@/lib/auth/client";
import { useI18n } from "@/i18n/provider";
import { markGuestTransferPending } from "@/lib/storage/guest-transfer";
import { WELCOME_PATH } from "@/components/welcome/WelcomeNotice";
import { AuthCard } from "@/components/auth-forms/AuthCard";
import { VerificationSent } from "@/components/auth-forms/VerificationSent";
import { nameAvailabilityHint, useNameAvailability } from "@/hooks/use-name-availability";
import { SETUP_REQUIRED } from "@/lib/setup/setup-codes";
import { MAX_NAME_LENGTH } from "@mi/core/rules";
import { displayNameProblem, NAME_TAKEN } from "@/lib/users/profile-rules";

export type AuthMode = "login" | "register";

/** Below the sign-up button: where the privacy policy is (a notice, no consent asked). */
function PrivacyNotice() {
  const { t } = useI18n();
  const [before, after] = t("auth.privacyNotice").split("{link}");
  return (
    <Typography variant="caption" color="text.secondary" align="center">
      {before}
      <Link component={NextLink} href="/privacy" underline="hover">
        {t("auth.privacyLink")}
      </Link>
      {after}
    </Typography>
  );
}

/** The library's sign-in lock: how long it lasts, and the way out. */
function SignInLockedMessage() {
  const { t } = useI18n();
  return (
    <>
      {t("auth.signInLocked")}{" "}
      <Link component={NextLink} href="/forgot-password" color="inherit">
        {t("auth.forgotPassword")}
      </Link>
    </>
  );
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReactNode>(null);
  /** Where the confirmation mail went; the form gives way to VerificationSent then. */
  const [mailSentTo, setMailSentTo] = useState<string | null>(null);
  // Registering: the name is checked while typing, so a taken one shows before sending.
  const [name, setName] = useState("");
  const availability = useNameAvailability(mode === "register" ? name : "");
  const availabilityHint = nameAvailabilityHint(availability);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    // The server refuses such a name with the same message; no need to ask it.
    if (mode === "register" && displayNameProblem(name)) return setError(t("auth.registerError"));
    setPending(true);
    setError(null);

    if (mode === "register") {
      const { data, error: signUpError } = await authClient.signUp.email({ name: name.trim(), email, password, callbackURL: WELCOME_PATH });
      setPending(false);
      if (signUpError) {
        setError(t(signUpError.code === NAME_TAKEN ? "account.nameTaken" : signUpError.code === SETUP_REQUIRED ? "setup.pending" : "auth.registerError"));
        return;
      }
      // This browser's guest patches move into the new account at its first sign-in here.
      markGuestTransferPending(email);
      // With verification on, the server answers this status only (no user, no session), also for a known address.
      if ((data as { status?: unknown } | null)?.status === "verification-sent") {
        setMailSentTo(email);
        return;
      }
      router.push(WELCOME_PATH);
      return;
    }

    let signInError: { status?: number; code?: string } | null = null;
    try {
      signInError = (await authClient.signIn.email({ email, password })).error ?? null;
    } catch {
      signInError = { status: 0 };
    }
    setPending(false);
    if (signInError) {
      // Only a 401 means wrong credentials. Anything else (403, server or network errors) is reported as such.
      if (signInError.code === "ACCOUNT_DISABLED") setError(t("auth.accountDisabled"));
      else if (signInError.status === 401) setError(t("auth.invalidCredentials"));
      else if (signInError.status === 403) setError(t("auth.notVerified"));
      else if (signInError.code === "TOO_MANY_ATTEMPTS") setError(<SignInLockedMessage />);
      else if (signInError.status === 429) setError(t("auth.tooManyAttempts"));
      else setError(t("auth.serverError"));
      return;
    }
    router.push("/");
  }

  return (
    <AuthCard title={mode === "register" ? t("auth.registerTitle") : t("auth.loginTitle")}>
      <Stack component="form" onSubmit={handleSubmit} noValidate spacing={2.5}>
        {mailSentTo ? (
          <VerificationSent email={mailSentTo} onUseOtherAddress={() => setMailSentTo(null)} />
        ) : (
          <>
            {mode === "register" && (
              <TextField
                name="name"
                label={t("auth.name")}
                autoComplete="name"
                required
                fullWidth
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={availabilityHint?.error}
                helperText={availabilityHint ? t(availabilityHint.key) : undefined}
                slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
              />
            )}
            <TextField name="email" type="email" label={t("auth.email")} autoComplete="email" required fullWidth />
            <TextField
              name="password"
              type="password"
              label={t("auth.password")}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              helperText={mode === "register" ? t("auth.passwordHint") : undefined}
              required
              fullWidth
            />
            {error && <Alert severity="error" role="alert">{error}</Alert>}
            <Button type="submit" variant="contained" size="large" disabled={pending || availability === "taken"}>
              {mode === "register" ? t("auth.registerSubmit") : t("auth.loginSubmit")}
            </Button>
            {mode === "register" ? <PrivacyNotice /> : null}
          </>
        )}
        {mode === "login" ? (
          <Link component={NextLink} href="/forgot-password" variant="body2" align="center">
            {t("auth.forgotPassword")}
          </Link>
        ) : null}
        <Link
          component={NextLink}
          href={mode === "login" ? "/register" : "/login"}
          variant="body2"
          align="center"
          underline="hover"
        >
          {t(mode === "login" ? "auth.goToRegister" : "auth.goToLogin")}
        </Link>
      </Stack>
    </AuthCard>
  );
}
