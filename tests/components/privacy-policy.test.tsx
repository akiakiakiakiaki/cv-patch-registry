import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";
import { I18nProvider } from "@/i18n/provider";
import { obscureEmail } from "@mi/core";

const CONTACT = { name: "Jane Doe", obscuredEmail: obscureEmail("privacy@example.com") };

function renderPolicy(contact: typeof CONTACT | null, locale: "de" | "en" = "en") {
  return render(
    <I18nProvider locale={locale}>
      <PrivacyPolicy contact={contact} />
    </I18nProvider>,
  );
}

describe("PrivacyPolicy", () => {
  // The provider keeps the chosen language in local storage; each test starts with the one it renders.
  beforeEach(() => window.localStorage.clear());

  it("names the controller and reveals the address only when asked to write a mail", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderPolicy(CONTACT);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Controller" })).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.queryByText("privacy@example.com")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Write an email" }));
    expect(open).toHaveBeenCalledWith("mailto:privacy@example.com", "_self");
    // Shown afterwards for copying, e.g. for webmail without a mail app.
    expect(screen.getByText("privacy@example.com")).toBeInTheDocument();
    open.mockRestore();
  });

  it("keeps the address out of the server-rendered HTML", () => {
    const html = renderToString(
      <I18nProvider locale="en">
        <PrivacyPolicy contact={CONTACT} />
      </I18nProvider>,
    );
    expect(html).toContain("Jane Doe");
    expect(html).not.toContain("privacy@example.com");
    expect(html).not.toContain("mailto:");
  });

  it("names the controller right before the rights that refer to them", () => {
    renderPolicy(CONTACT);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings.at(-2)).toBe("Controller");
    expect(headings.at(-1)).toBe("Your rights");
  });

  it("leaves the contact block out without one", () => {
    renderPolicy(null);
    expect(screen.queryByRole("heading", { name: "Controller" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your rights" })).toBeInTheDocument();
  });

  it("explains the activity log, sessions and service providers", () => {
    renderPolicy(null, "de");
    for (const heading of ["Aktivitätsprotokoll", "Anmeldung und Sitzungen", "Dienstleister", "Besuch der Website, auch ohne Konto"]) {
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/keine IP-Adressen/)).toBeInTheDocument();
  });

  it.each([
    [
      "de",
      "Besuch der Website, auch ohne Konto",
      "Anmeldesperre: Zum Schutz vor dem Durchprobieren von Passwörtern zählen wir Anmeldeversuche. Dafür speichern wir eine Prüfsumme (Hash) der eingegebenen E-Mail-Adresse und eine Prüfsumme deiner IP-Adresse, auch wenn zu der E-Mail-Adresse kein Konto existiert. Nach 5 falschen Passwörtern ist die Anmeldung für bis zu 15 Minuten gesperrt. Ein Zähler wirkt höchstens 15 Minuten und wird danach bei einer späteren automatischen Bereinigung gelöscht. Nach einer erfolgreichen Anmeldung löschen wir den Zähler zur E-Mail-Adresse sofort.",
      "Versucht jemand, mit deiner bereits registrierten E-Mail-Adresse ein neues Konto anzulegen, bekommst du an diese Adresse einen Hinweis mit einem Link zu „Passwort vergessen“, damit du davon erfährst und wieder in dein Konto kommst.",
    ],
    [
      "en",
      "Visiting the website, also without an account",
      "Sign-in lock: to protect against password guessing, we count sign-in attempts. For this we store a checksum (hash) of the email address entered and a checksum of your IP address, also if no account exists for that email address. After 5 wrong passwords, sign-in is locked for up to 15 minutes. A counter is effective for at most 15 minutes and is deleted afterwards during a later automatic clean-up. After a successful sign-in, we delete the counter for the email address immediately.",
      "If someone tries to create a new account with your already registered email address, you receive a notice at that address with a link to \"Forgot password\", so that you know about it and can get back into your account.",
    ],
  ] as const)("describes the sign-in lock and the already-registered mail (%s)", (locale, visit, signInLock, mailSentence) => {
    renderPolicy(null, locale);
    const items = within(screen.getByRole("region", { name: visit })).getAllByRole("listitem");
    // Right after the abuse protection, still above the section's legal basis.
    expect(items[2]).toHaveTextContent(signInLock);
    expect(screen.getByRole("region", { name: locale === "de" ? "E-Mails" : "Emails" })).toHaveTextContent(mailSentence);
  });

  it("has no axe violations", async () => {
    const { container } = renderPolicy(CONTACT);
    expect(await axe(container)).toHaveNoViolations();
  });
});
