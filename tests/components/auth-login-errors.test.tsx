import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth-forms/AuthForm";
import { I18nProvider } from "@/i18n/provider";

const signIn = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { signIn: { email: (...args: unknown[]) => signIn(...args) } },
}));

const LABELS = {
  en: { email: /^Email/, password: /^Password/, submit: "Sign in" },
  de: { email: /^E-Mail/, password: /^Passwort/, submit: "Anmelden" },
};

async function submitWith(result: () => Promise<unknown>, locale: "de" | "en" = "en") {
  signIn.mockImplementation(result);
  const user = userEvent.setup();
  render(
    <I18nProvider locale={locale}>
      <AuthForm mode="login" />
    </I18nProvider>,
  );
  await user.type(screen.getByLabelText(LABELS[locale].email), "player@example.test");
  await user.type(screen.getByLabelText(LABELS[locale].password), "whatever-password");
  await user.click(screen.getByRole("button", { name: LABELS[locale].submit }));
  return screen.findByRole("alert");
}

describe("login error messages", () => {
  // The provider keeps the chosen language in local storage; each test starts with the one it renders.
  beforeEach(() => window.localStorage.clear());

  it("says the credentials are wrong only for a 401", async () => {
    const alert = await submitWith(async () => ({ error: { status: 401 } }));
    expect(alert).toHaveTextContent("Email or password is incorrect");
  });

  it("explains an unverified address for a 403", async () => {
    const alert = await submitWith(async () => ({ error: { status: 403 } }));
    expect(alert).toHaveTextContent("verify your email address");
  });

  it("says the account was deactivated, not that the address is unverified", async () => {
    const alert = await submitWith(async () => ({ error: { status: 403, code: "ACCOUNT_DISABLED" } }));
    expect(alert).toHaveTextContent("This account has been deactivated.");
  });

  it.each([
    ["en", "Too many sign-in attempts. Sign-in is locked for up to 15 minutes. Setting a new password unlocks your account right away. If the lock applies to your network, only waiting helps.", "Forgot password?"],
    ["de", "Zu viele Anmeldeversuche. Die Anmeldung ist für bis zu 15 Minuten gesperrt. Mit einem neuen Passwort ist dein Konto sofort wieder frei. Gilt die Sperre für dein Netzwerk, hilft nur Warten.", "Passwort vergessen?"],
  ] as const)("names the lock's length and links to a new password after the library's lockout (%s)", async (locale, message, linkName) => {
    const alert = await submitWith(async () => ({ error: { status: 429, code: "TOO_MANY_ATTEMPTS" } }), locale);
    expect(alert).toHaveTextContent(message);
    expect(within(alert).getByRole("link", { name: linkName })).toHaveAttribute("href", "/forgot-password");
  });

  it("asks to wait after the rate limit, which sends no code", async () => {
    const alert = await submitWith(async () => ({ error: { status: 429 } }));
    expect(alert).toHaveTextContent("Too many attempts. Please wait a moment and try again.");
    expect(within(alert).queryByRole("link")).not.toBeInTheDocument();
  });

  it("does not blame the password for a server error", async () => {
    const alert = await submitWith(async () => ({ error: { status: 500 } }));
    expect(alert).toHaveTextContent("could not process the request");
    expect(alert).not.toHaveTextContent("incorrect");
  });

  it("treats a network failure as a server problem", async () => {
    const alert = await submitWith(async () => {
      throw new TypeError("fetch failed");
    });
    expect(alert).toHaveTextContent("could not process the request");
  });
});
