"use client";

import { useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { AuthCard } from "@/components/auth-forms/AuthCard";
import { HiddenUsername } from "@/components/hidden-username/HiddenUsername";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";
import { api, type ApiResult } from "@/lib/api/client";
import { MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH } from "@mi/core/rules";
import { displayNameProblem } from "@/lib/users/profile-rules";

/** What a refused step tells the person; anything unexpected as a server error. */
function failureMessage(result: Extract<ApiResult<unknown>, { ok: false }>): MessageKey {
  if (result.error === "wrong-token") return "setup.wrongToken";
  if (result.error === "locked") return "auth.tooManyAttempts";
  if (result.error === "closed") return "setup.closed";
  if (result.error === "busy") return "setup.busy";
  if (result.error === "invalid" || result.error === "invalid-name") return "setup.invalid";
  return "auth.serverError";
}

/**
 * The first-run setup in two steps: the setup token, then the owner's account. The token stays in memory only and is
 * sent again with the account, where the server checks it once more.
 */
export function SetupWizard() {
  const { t } = useI18n();
  const [step, setStep] = useState<"token" | "account">("token");
  const [token, setToken] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [starterPack, setStarterPack] = useState(false);
  const mismatch = repeat.length > 0 && repeat !== password;

  async function checkToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await api.setup.checkToken(token);
    setPending(false);
    if (!result.ok) return setError(failureMessage(result));
    setStep("account");
  }

  async function createOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== repeat) return setError("setup.passwordMismatch");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (displayNameProblem(name)) return setError("setup.invalid");
    setPending(true);
    setError(null);
    const result = await api.setup.createOwner({ token, name, email: String(form.get("email") ?? "").trim(), password, starterPack });
    if (!result.ok) {
      setPending(false);
      return setError(failureMessage(result));
    }
    // A full load, so header and menus show the new owner.
    window.location.assign(result.data.signedIn ? "/admin" : "/login");
  }

  const errorAlert = error ? (
    <Alert severity="error" role="alert">
      {t(error)}
    </Alert>
  ) : null;

  return (
    <AuthCard title={t("setup.title")}>
      {step === "token" ? (
        // Keyed per step: otherwise React reuses the fields, and the token would show up in the next step's fields.
        <Stack key="token" component="form" onSubmit={checkToken} noValidate spacing={2.5}>
          <Typography>{t("setup.tokenIntro")}</Typography>
          <HiddenUsername email="setup" />
          <TextField
            name="token"
            type="password"
            label={t("setup.token")}
            autoComplete="off"
            required
            fullWidth
            value={token}
            onChange={(event) => setToken(event.target.value)}
          />
          {errorAlert}
          <Button type="submit" variant="contained" size="large" disabled={pending || !token.trim()}>
            {t("setup.next")}
          </Button>
        </Stack>
      ) : (
        <Stack key="account" component="form" onSubmit={createOwner} noValidate spacing={2.5}>
          <Typography>{t("setup.accountIntro")}</Typography>
          <TextField name="name" label={t("auth.name")} autoComplete="name" required fullWidth slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }} />
          <TextField name="email" type="email" label={t("auth.email")} autoComplete="email" required fullWidth />
          <TextField
            name="password"
            type="password"
            label={t("auth.password")}
            autoComplete="new-password"
            helperText={t("auth.passwordHint")}
            required
            fullWidth
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            name="repeat"
            type="password"
            label={t("setup.passwordRepeat")}
            autoComplete="new-password"
            required
            fullWidth
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
            error={mismatch}
            helperText={mismatch ? t("setup.passwordMismatch") : undefined}
          />
          <FormControlLabel
            control={<Checkbox checked={starterPack} onChange={(event) => setStarterPack(event.target.checked)} />}
            label={t("setup.starterPack")}
          />
          <Typography variant="body2" color="text.secondary">
            {t("setup.removeTokenHint")}
          </Typography>
          {errorAlert}
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: "space-between" }}>
            <Button
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                setStep("token");
              }}
            >
              {t("setup.back")}
            </Button>
            <Button type="submit" variant="contained" size="large" disabled={pending || password.length < MIN_PASSWORD_LENGTH || repeat !== password}>
              {t("setup.submit")}
            </Button>
          </Stack>
        </Stack>
      )}
    </AuthCard>
  );
}
