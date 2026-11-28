/** Who is responsible for this instance, as the privacy policy names them. */
export interface PrivacyContact {
  name: string;
  email: string;
}

/**
 * The controller named in the privacy policy, from PRIVACY_CONTACT_NAME and PRIVACY_CONTACT_EMAIL (set per instance,
 * so no personal data lives in the repository). Null unless both are set; the policy then has no contact block.
 */
export function privacyContact(env: Readonly<Record<string, string | undefined>> = process.env): PrivacyContact | null {
  const name = env.PRIVACY_CONTACT_NAME?.trim();
  const email = env.PRIVACY_CONTACT_EMAIL?.trim();
  return name && email ? { name, email } : null;
}
