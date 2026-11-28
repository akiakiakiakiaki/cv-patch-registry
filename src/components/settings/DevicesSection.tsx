"use client";

import { useCallback, useEffect, useState } from "react";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import { Notice, Section, type Message } from "@/components/settings/SettingsSection";
import { authClient } from "@/lib/auth/client";
import { describeUserAgent } from "@/lib/utils/user-agent";
import { formatTimestamp } from "@/lib/utils/date-format";
import { useI18n } from "@/i18n/provider";

interface Device {
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date | string;
}

/** Where the account is signed in (Better Auth's sessions), with signing out one or all other devices. */
export function DevicesSection({ currentToken }: { currentToken: string }) {
  const { locale, t } = useI18n();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(async () => {
    const { data, error } = await authClient.listSessions();
    if (error || !data) return setMessage({ severity: "error", key: "settings.devicesFailed" });
    // This device first, then the newest sign-in.
    const sorted = [...data].sort((a, b) =>
      a.token === currentToken ? -1 : b.token === currentToken ? 1 : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    setDevices(sorted);
  }, [currentToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function signOut(action: () => Promise<{ error: unknown }>) {
    setMessage(null);
    const { error } = await action();
    if (error) setMessage({ severity: "error", key: "settings.devicesFailed" });
    await load();
  }

  const nameOf = (device: Device) => {
    const described = describeUserAgent(device.userAgent);
    return described ? t("settings.deviceOn", described) : t("settings.deviceUnknown");
  };
  const others = devices?.filter((device) => device.token !== currentToken) ?? [];

  return (
    <Section id="devices" title={t("settings.devicesTitle")}>
      <Typography variant="body2" color="text.secondary">
        {t("settings.devicesText")}
      </Typography>
      {devices ? (
        <List dense>
          {devices.map((device) => {
            const since = formatTimestamp(new Date(device.createdAt).toISOString(), locale);
            const current = device.token === currentToken;
            return (
              <ListItem
                key={device.token}
                disableGutters
                secondaryAction={
                  current ? (
                    <Chip size="small" color="primary" label={t("settings.thisDevice")} />
                  ) : (
                    <Button
                      size="small"
                      aria-label={t("settings.deviceSignOutAria", { device: nameOf(device), date: since })}
                      onClick={() => void signOut(() => authClient.revokeSession({ token: device.token }))}
                    >
                      {t("settings.deviceSignOut")}
                    </Button>
                  )
                }
              >
                <ListItemText
                  primary={nameOf(device)}
                  secondary={[t("settings.deviceSince", { date: since }), device.ipAddress].filter(Boolean).join(" · ")}
                />
              </ListItem>
            );
          })}
        </List>
      ) : null}
      {others.length > 0 ? (
        <Button variant="outlined" onClick={() => void signOut(() => authClient.revokeOtherSessions())}>
          {t("settings.signOutOthers")}
        </Button>
      ) : null}
      <Notice message={message} />
    </Section>
  );
}
