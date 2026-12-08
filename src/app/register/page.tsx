import { AuthPage } from "@/components/auth-forms/AuthCard";
import { AuthForm } from "@/components/auth-forms/AuthForm";
import { SetupPending } from "@/components/setup/SetupNotices";
import { serverDatabase } from "@/lib/db/server";
import { hasAnyAccount } from "@/lib/setup/setup-service";

// Asks the database whether the instance is set up: rendered per request, never at build time.
export const dynamic = "force-dynamic";

/** Registration opens once the setup has created the owner. */
export default async function RegisterPage() {
  const setUp = await hasAnyAccount(await serverDatabase());
  return (
    <AuthPage>
      {setUp ? <AuthForm mode="register" /> : <SetupPending />}
    </AuthPage>
  );
}
