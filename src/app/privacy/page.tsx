import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";
import { privacyContact } from "@/lib/legal/privacy-contact";
import { obscureEmail } from "@/lib/utils/obscured-email";

// The contact comes from the instance's environment at request time, not from the build.
export const dynamic = "force-dynamic";

/** Public page: the privacy policy, linked in the footer and at sign-up. */
export default function PrivacyPage() {
  const contact = privacyContact();
  // The address leaves the server obscured only, so crawlers find it neither in the HTML nor in the page data.
  return <PrivacyPolicy contact={contact && { name: contact.name, obscuredEmail: obscureEmail(contact.email) }} />;
}
