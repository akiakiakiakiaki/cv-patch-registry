"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { PAGE_GUTTER } from "@/components/app-shell/layout";
import { ObscuredEmailButton } from "@/components/obscured-email/ObscuredEmailButton";
import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/provider";

/** The controller as the page receives it: the address obscured (see obscureEmail). */
export type ShownPrivacyContact = { name: string; obscuredEmail: string };

/** A section of the policy: a heading and its paragraphs and lists, in order. */
type PolicyBlock = { text: MessageKey } | { items: readonly MessageKey[] };
type PolicySection = { title: MessageKey; blocks: readonly PolicyBlock[] };

/** Where the controller appears: right before the rights, which refer to them. */
const CONTROLLER = "controller";

const SECTIONS: ReadonlyArray<PolicySection | typeof CONTROLLER> = [
  { title: "privacy.overview.title", blocks: [{ text: "privacy.overview.p1" }, { text: "privacy.overview.p2" }] },
  {
    title: "privacy.visit.title",
    blocks: [
      { items: ["privacy.visit.serverLogs", "privacy.visit.rateLimit", "privacy.visit.signInLock", "privacy.visit.browser"] },
      { text: "privacy.visit.basis" },
    ],
  },
  {
    title: "privacy.account.title",
    blocks: [
      { text: "privacy.account.p1" },
      { items: ["privacy.account.name", "privacy.account.password", "privacy.account.image", "privacy.account.settings", "privacy.account.content"] },
      { text: "privacy.account.guestPatches" },
      { text: "privacy.account.basis" },
    ],
  },
  { title: "privacy.public.title", blocks: [{ text: "privacy.public.p1" }] },
  { title: "privacy.sessions.title", blocks: [{ text: "privacy.sessions.p1" }, { text: "privacy.sessions.p2" }] },
  {
    title: "privacy.activity.title",
    blocks: [{ text: "privacy.activity.p1" }, { text: "privacy.activity.p2" }, { text: "privacy.activity.retention" }, { text: "privacy.activity.basis" }],
  },
  { title: "privacy.mail.title", blocks: [{ text: "privacy.mail.p1" }] },
  {
    title: "privacy.processors.title",
    blocks: [
      { text: "privacy.processors.p1" },
      { items: ["privacy.processors.vercel", "privacy.processors.supabase", "privacy.processors.brevo"] },
      { text: "privacy.processors.transfer" },
    ],
  },
  { title: "privacy.backups.title", blocks: [{ text: "privacy.backups.p1" }] },
  { title: "privacy.deletion.title", blocks: [{ text: "privacy.deletion.p1" }] },
  CONTROLLER,
  { title: "privacy.rights.title", blocks: [{ text: "privacy.rights.p1" }, { text: "privacy.rights.p2" }, { text: "privacy.rights.p3" }] },
];

/** The privacy policy; the contact block appears only when the instance names one (see privacyContact). */
export function PrivacyPolicy({ contact }: { contact: ShownPrivacyContact | null }) {
  const { t } = useI18n();
  return (
    <Box component="main" sx={{ p: PAGE_GUTTER, py: 4 }}>
      <Stack spacing={3} sx={{ maxWidth: 760, mx: "auto" }}>
        <div>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            {t("privacy.title")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("privacy.updated")}
          </Typography>
        </div>
        {SECTIONS.map((section) =>
          section === CONTROLLER ? (
            contact ? <ControllerSection key={CONTROLLER} contact={contact} /> : null
          ) : (
            <section key={section.title} aria-labelledby={section.title}>
              <Typography id={section.title} variant="h6" component="h2" gutterBottom>
                {t(section.title)}
              </Typography>
              <Stack spacing={1.5}>
                {section.blocks.map((block) =>
                  "text" in block ? (
                    <Typography key={block.text} variant="body1">
                      {t(block.text)}
                    </Typography>
                  ) : (
                    <Box key={block.items[0]} component="ul" sx={{ m: 0, pl: 3 }}>
                      {block.items.map((item) => (
                        <Typography key={item} component="li" variant="body1" sx={{ mb: 0.5 }}>
                          {t(item)}
                        </Typography>
                      ))}
                    </Box>
                  ),
                )}
              </Stack>
            </section>
          ),
        )}
      </Stack>
    </Box>
  );
}

/** Who is responsible, with a button that reveals the address only on click. */
function ControllerSection({ contact }: { contact: ShownPrivacyContact }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="privacy-controller">
      <Typography id="privacy-controller" variant="h6" component="h2" gutterBottom>
        {t("privacy.controller.title")}
      </Typography>
      <Typography variant="body1">{t("privacy.controller.p1")}</Typography>
      <Stack component="address" direction="row" spacing={2} sx={{ fontStyle: "normal", mt: 1, alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
        <Typography variant="body1">{contact.name}</Typography>
        <ObscuredEmailButton obscured={contact.obscuredEmail} label={t("privacy.controller.writeMail")} />
      </Stack>
    </section>
  );
}
