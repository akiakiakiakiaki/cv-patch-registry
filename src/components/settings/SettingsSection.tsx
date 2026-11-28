"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

/** The outcome of a settings action, shown below it. */
export type Message = { severity: "success" | "error"; key: MessageKey } | null;

/** The settings page's sections, in the order of the page and its side pane. */
export const SETTINGS_SECTIONS = ["profile", "password", "privacy", "devices", "deletion"] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number];

/**
 * One titled card of the settings page. The side pane leads to it by its id and gives it the focus, so it can take
 * the focus without being a stop when tabbing.
 */
export function Section({ id, title, children }: { id: SettingsSectionId; title: string; children: ReactNode }) {
  return (
    <Card
      variant="outlined"
      component="section"
      id={id}
      tabIndex={-1}
      aria-label={title}
      sx={{ scrollMarginTop: 16, "&:focus": { outline: "none" } }}
    >
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1.5 }}>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

export function Notice({ message }: { message: Message }) {
  const { t } = useI18n();
  return message ? (
    <Alert severity={message.severity} sx={{ mt: 2 }}>
      {t(message.key)}
    </Alert>
  ) : null;
}
