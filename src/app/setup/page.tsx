import { notFound } from "next/navigation";
import { AuthPage } from "@/components/auth-forms/AuthCard";
import { SetupTokenMissing } from "@/components/setup/SetupNotices";
import { SetupWizard } from "@/components/setup/SetupWizard";
import { serverDatabase } from "@/lib/db/server";
import { setupStatus } from "@/lib/setup/setup-service";

// Depends on the database and the environment: rendered per request, never at build time.
export const dynamic = "force-dynamic";

/** The first-run setup; once any account exists it is gone (404), like its API. */
export default async function SetupPage() {
  const status = await setupStatus(await serverDatabase(), process.env.SETUP_TOKEN);
  if (status === "closed") notFound();
  return (
    <AuthPage>
      {status === "open" ? <SetupWizard /> : <SetupTokenMissing state={status} />}
    </AuthPage>
  );
}
