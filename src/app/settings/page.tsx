import { redirect } from "next/navigation";
import { SettingsView } from "@/components/settings/SettingsView";
import { requireUser } from "@/lib/auth/session";

// Depends on the signed-in user: rendered per request, never at build time.
export const dynamic = "force-dynamic";

/** The own account's settings; visitors are sent to the sign-in. */
export default async function SettingsPage() {
  if (!(await requireUser())) redirect("/login");
  return <SettingsView />;
}
