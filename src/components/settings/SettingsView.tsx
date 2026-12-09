"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import { AppDialog } from "@/components/app-dialog/AppDialog";
import { useConfirmDialog } from "@/components/confirm-dialog/ConfirmDialog";
import { Inactive } from "@/components/inactive/Inactive";
import { PersonAvatar } from "@/components/person-avatar/PersonAvatar";
import { AvatarCropDialog } from "@/components/settings/AvatarCropDialog";
import { cropToAvatar, type CropArea } from "@/components/settings/crop-image";
import { Notice, Section, SETTINGS_SECTIONS, type Message, type SettingsSectionId } from "@/components/settings/SettingsSection";
import { SidePaneLayout } from "@/components/side-pane/SidePaneLayout";
import { useSectionNavigation } from "@/hooks/use-section-navigation";
import type { MessageKey } from "@/i18n/messages";
import { PrivacySection } from "@/components/settings/PrivacySection";
import { DevicesSection } from "@/components/settings/DevicesSection";
import { HiddenUsername } from "@/components/hidden-username/HiddenUsername";
import { api } from "@/lib/api/client";
import { authClient } from "@/lib/auth/client";
import { roleForUser } from "@/lib/auth/roles";
import { displayNameProblem, MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH } from "@mi/core/rules";
import { NAME_TAKEN } from "@/lib/users/profile-rules";
import { nameAvailabilityHint, useNameAvailability } from "@/hooks/use-name-availability";
import { useI18n } from "@/i18n/provider";

const SECTION_TITLES: Record<SettingsSectionId, MessageKey> = {
  profile: "settings.profileTitle",
  password: "settings.passwordTitle",
  privacy: "settings.privacyTitle",
  devices: "settings.devicesTitle",
  deletion: "settings.deletionTitle",
};

/**
 * The signed-in account's own settings: picture and display name, password, privacy, signed-in devices, and asking
 * for deletion.
 */
export function SettingsView() {
  const { t } = useI18n();
  const { data: session, refetch } = authClient.useSession();
  // Lives here: asking for deletion signs out, which removes the sections while the notice is still open.
  const [deletionNotice, setDeletionNotice] = useState<DeletionNotice>(null);
  const user = session?.user;
  // Once requested the user is signed out already, so closing starts over on the start page.
  const closeNotice = () => (deletionNotice === "requested" ? window.location.assign("/") : setDeletionNotice(null));
  const { active, goTo } = useSectionNavigation(SETTINGS_SECTIONS);
  const items = SETTINGS_SECTIONS.map((id) => ({ href: `#${id}`, label: t(SECTION_TITLES[id]), current: active === id, onClick: goTo(id) }));
  return (
    <SidePaneLayout title={t("settings.title")} items={items}>
      {user ? (
        <Stack spacing={2} sx={{ maxWidth: 720 }}>
          <ProfileSection name={user.name} image={user.image ?? null} onChanged={() => void refetch()} />
          <PasswordSection email={user.email} />
          <PrivacySection showName={user.showNameOnPublicPatches ?? true} onChanged={() => void refetch()} />
          <DevicesSection currentToken={session.session.token} />
          <DeletionSection ownerAccount={roleForUser(user) === "owner"} onNotice={setDeletionNotice} />
        </Stack>
      ) : null}
      <AppDialog
        open={deletionNotice !== null}
        onClose={closeNotice}
        title={t(deletionNotice === "failed" ? "account.requestDeletionFailedTitle" : "account.requestDeletionDoneTitle")}
        describedByContent
        actions={
          <Button variant="contained" onClick={closeNotice}>
            {t("dialog.close")}
          </Button>
        }
      >
        <Typography>{t(deletionNotice === "failed" ? "account.requestDeletionFailed" : "account.requestDeletionDone")}</Typography>
      </AppDialog>
    </SidePaneLayout>
  );
}

function ProfileSection({ name, image, onChanged }: { name: string; image: string | null; onChanged: () => void }) {
  const { t } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [savingPicture, setSavingPicture] = useState(false);
  const [pictureMessage, setPictureMessage] = useState<Message>(null);
  const [draftName, setDraftName] = useState(name);
  const availability = useNameAvailability(draftName, name);
  const availabilityHint = nameAvailabilityHint(availability);
  const [savingName, setSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState<Message>(null);

  // The chosen file is shown from an object URL while cropping; it is released once the dialog closes.
  useEffect(() => () => (cropSource ? URL.revokeObjectURL(cropSource) : undefined), [cropSource]);

  async function savePicture(area: CropArea) {
    setSavingPicture(true);
    try {
      const picture = await cropToAvatar(cropSource!, area).catch(() => null);
      if (!picture) return setPictureMessage({ severity: "error", key: "settings.avatarUnreadable" });
      const saved = await api.account.uploadAvatar(picture);
      if (!saved.ok) return setPictureMessage({ severity: "error", key: saved.error === "quota" ? "settings.avatarQuota" : "settings.avatarFailed" });
      setPictureMessage({ severity: "success", key: "settings.avatarSaved" });
      onChanged();
    } finally {
      setSavingPicture(false);
      setCropSource(null);
    }
  }

  async function removePicture() {
    const removed = await api.account.removeAvatar();
    setPictureMessage(removed.ok ? { severity: "success", key: "settings.avatarRemoved" } : { severity: "error", key: "settings.avatarFailed" });
    if (removed.ok) onChanged();
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingName(true);
    const { error } = await authClient.updateUser({ name: draftName.trim() });
    setSavingName(false);
    if (error) return setNameMessage({ severity: "error", key: error.code === NAME_TAKEN ? "account.nameTaken" : "settings.nameFailed" });
    setNameMessage({ severity: "success", key: "settings.nameSaved" });
    if (!error) onChanged();
  }

  const nameInvalid = displayNameProblem(draftName) !== null;
  return (
    <Section id="profile" title={t("settings.profileTitle")}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
        <PersonAvatar image={image} size={96} />
        <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
            <Button variant="outlined" onClick={() => fileInput.current?.click()}>
              {t(image ? "settings.avatarChange" : "settings.avatarUpload")}
            </Button>
            {image ? <Button onClick={() => void removePicture()}>{t("settings.avatarRemove")}</Button> : null}
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {t("settings.avatarHint")}
          </Typography>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label={t("settings.avatarUpload")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              setPictureMessage(null);
              if (!file) return;
              // The dialog hides the page from assistive technology; the button that opened it must not keep the focus.
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              setCropSource(URL.createObjectURL(file));
            }}
          />
        </Stack>
      </Stack>
      <Notice message={pictureMessage} />
      <AvatarCropDialog src={cropSource} saving={savingPicture} onCancel={() => setCropSource(null)} onSave={(area) => void savePicture(area)} />

      <Box component="form" onSubmit={(event) => void saveName(event)} sx={{ mt: 3 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "flex-start" } }}>
          <TextField
            label={t("settings.name")}
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            error={nameInvalid || availabilityHint?.error}
            helperText={availabilityHint ? t(availabilityHint.key) : t("settings.nameHint")}
            autoComplete="nickname"
            size="small"
            fullWidth
            slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
          />
          <Button type="submit" variant="contained" disabled={nameInvalid || savingName || availability !== "available"} sx={{ flexShrink: 0, mt: { sm: 0.25 } }}>
            {t("settings.nameSave")}
          </Button>
        </Stack>
        <Notice message={nameMessage} />
      </Box>
    </Section>
  );
}

function PasswordSection({ email }: { email: string }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const tooShort = next.length > 0 && next.length < MIN_PASSWORD_LENGTH;
  const mismatch = repeat.length > 0 && repeat !== next;
  const ready = current.length > 0 && next.length >= MIN_PASSWORD_LENGTH && repeat === next;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    setSaving(true);
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setSaving(false);
    if (error) return setMessage({ severity: "error", key: error.code === "INVALID_PASSWORD" ? "settings.passwordWrong" : "settings.passwordFailed" });
    setCurrent("");
    setNext("");
    setRepeat("");
    setMessage({ severity: "success", key: "settings.passwordSaved" });
  }

  return (
    <Section id="password" title={t("settings.passwordTitle")}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t("settings.passwordText")}
      </Typography>
      <Stack component="form" spacing={2} onSubmit={(event) => void save(event)} sx={{ maxWidth: 400 }}>
        <HiddenUsername email={email} />
        <TextField type="password" label={t("settings.currentPassword")} autoComplete="current-password" size="small" value={current} onChange={(event) => setCurrent(event.target.value)} />
        <TextField
          type="password"
          label={t("settings.newPassword")}
          autoComplete="new-password"
          size="small"
          value={next}
          error={tooShort}
          helperText={t("auth.passwordHint")}
          onChange={(event) => setNext(event.target.value)}
        />
        <TextField
          type="password"
          label={t("auth.confirmPassword")}
          autoComplete="new-password"
          size="small"
          value={repeat}
          error={mismatch}
          helperText={mismatch ? t("auth.passwordMismatch") : undefined}
          onChange={(event) => setRepeat(event.target.value)}
        />
        <Button type="submit" variant="contained" disabled={!ready || saving} sx={{ alignSelf: "flex-start" }}>
          {t("settings.passwordSave")}
        </Button>
      </Stack>
      <Notice message={message} />
    </Section>
  );
}

/** After asking for deletion: done (the user is signed out already), or the request could not be sent. */
type DeletionNotice = "requested" | "failed" | null;

/** Asking for deletion; shown but inactive for the owner, who cannot ask (see requestAccountDeletion). */
function DeletionSection({ ownerAccount, onNotice }: { ownerAccount: boolean; onNotice: (notice: DeletionNotice) => void }) {
  const { t } = useI18n();
  const { confirm, dialog } = useConfirmDialog();

  async function requestDeletion() {
    const confirmed = await confirm({
      tone: "danger",
      title: t("account.requestDeletionTitle"),
      content: t("account.requestDeletionText"),
      confirmLabel: t("account.requestDeletion"),
    });
    if (!confirmed) return;
    if (!(await api.account.requestDeletion()).ok) return onNotice("failed");
    onNotice("requested");
    await authClient.signOut();
  }

  return (
    <Section id="deletion" title={t("settings.deletionTitle")}>
      <Inactive inactive={ownerAccount}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t("settings.deletionText")}
        </Typography>
        <Button color="error" variant="outlined" startIcon={<PersonRemoveIcon />} disabled={ownerAccount} onClick={() => void requestDeletion()}>
          {t("account.requestDeletion")}
        </Button>
      </Inactive>
      {ownerAccount ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
          {t("settings.deletionOwner")}
        </Typography>
      ) : null}
      {dialog}
    </Section>
  );
}
