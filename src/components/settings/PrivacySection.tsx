"use client";

import { useState } from "react";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import { SavingSwitch } from "@/components/admin/SavingSwitch";
import { Notice, Section, type Message } from "@/components/settings/SettingsSection";
import { api } from "@/lib/api/client";
import { useI18n } from "@/i18n/provider";

/** Whether the own name and picture appear next to public patches, and downloading everything stored. */
export function PrivacySection({ showName, onChanged }: { showName: boolean; onChanged: () => void }) {
  const { t } = useI18n();
  const [message, setMessage] = useState<Message>(null);

  return (
    <Section id="privacy" title={t("settings.privacyTitle")}>
      <Stack spacing={0.5}>
        <SavingSwitch
          checked={showName}
          label={() => t("settings.showName")}
          save={async (next) => {
            setMessage(null);
            const saved = await api.account.setPrivacy({ showNameOnPublicPatches: next });
            return saved.ok ? saved.data.showNameOnPublicPatches : null;
          }}
          onSaved={onChanged}
          onError={() => setMessage({ severity: "error", key: "settings.privacyFailed" })}
        />
        <Typography variant="caption" color="text.secondary">
          {t("settings.showNameHint")}
        </Typography>
      </Stack>
      <Notice message={message} />
      <Divider sx={{ my: 2 }} />
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t("settings.dataText")}
      </Typography>
      <Button variant="outlined" startIcon={<DownloadIcon />} component="a" href="/api/account/data-export" download>
        {t("settings.dataDownload")}
      </Button>
    </Section>
  );
}
