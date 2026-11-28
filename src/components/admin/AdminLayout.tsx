"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SidePaneLayout } from "@/components/side-pane/SidePaneLayout";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

/** The admin area's sections, in the order of the side pane. */
const SECTIONS: ReadonlyArray<{ href: string; label: MessageKey; ownerOnly?: boolean }> = [
  { href: "/admin/synths", label: "admin.synths.nav" },
  { href: "/admin/patches", label: "admin.patches.nav" },
  { href: "/admin/users", label: "admin.users.nav" },
  { href: "/admin/samples", label: "admin.samples.nav" },
  { href: "/admin/backup", label: "admin.backup.nav", ownerOnly: true },
  { href: "/admin/activity", label: "admin.activity.nav", ownerOnly: true },
];

/**
 * Admin area: a side pane with the sections, the selected section's page beside it.
 * @param isOwner Shows the owner's sections: Import/Export and Activity (see canManageBackups, canViewActivity).
 */
export function AdminLayout({ children, isOwner = false }: { children: ReactNode; isOwner?: boolean }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const items = SECTIONS.filter((section) => !section.ownerOnly || isOwner).map((section) => ({
    href: section.href,
    label: t(section.label),
    current: pathname === section.href || pathname.startsWith(`${section.href}/`),
  }));
  return (
    <SidePaneLayout title={t("admin.title")} items={items}>
      {children}
    </SidePaneLayout>
  );
}
