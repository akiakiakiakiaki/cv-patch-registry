import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";
import { I18nProvider } from "@/i18n/provider";
import { obscureEmail } from "@/lib/utils/obscured-email";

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

  it("has no axe violations", async () => {
    const { container } = renderPolicy(CONTACT);
    expect(await axe(container)).toHaveNoViolations();
  });
});
