/**
 * Tells browsers and password managers which account a password form belongs to; they expect a (possibly hidden)
 * username field in every form with a password field.
 */
export function HiddenUsername({ email }: { email: string }) {
  return <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />;
}
