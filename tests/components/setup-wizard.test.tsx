import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SetupPending, SetupTokenMissing } from "@/components/setup/SetupNotices";
import { SetupWizard } from "@/components/setup/SetupWizard";
import { I18nProvider } from "@/i18n/provider";

const TOKEN = "s3tup-token-with-enough-random-characters-0123456789";

function renderWithLocale(node: React.ReactNode) {
  return render(<I18nProvider locale="en">{node}</I18nProvider>);
}

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => window.localStorage.clear());

describe("SetupWizard", () => {
  it("asks for the token first, then creates the owner with it and opens the admin area", async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const fetchMock = vi.fn(async (path: string) => (path === "/api/setup/token" ? answer(200, { ok: true }) : answer(201, { ok: true, signedIn: true })));
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<SetupWizard />);

    await user.type(screen.getByLabelText(/Setup token/), TOKEN);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/setup/token", expect.objectContaining({ body: JSON.stringify({ token: TOKEN }) }));

    await user.type(await screen.findByRole("textbox", { name: "Name" }), "Olga Owner");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "olga@example.test");
    await user.type(screen.getByLabelText(/^Password/), "olga-password-1");
    await user.type(screen.getByLabelText(/Repeat password/), "olga-password-2");
    expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create owner" })).toBeDisabled();

    await user.clear(screen.getByLabelText(/Repeat password/));
    await user.type(screen.getByLabelText(/Repeat password/), "olga-password-1");
    await user.click(screen.getByRole("checkbox", { name: /Starter pack/ }));
    await user.click(screen.getByRole("button", { name: "Create owner" }));
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/setup",
      expect.objectContaining({ body: JSON.stringify({ token: TOKEN, name: "Olga Owner", email: "olga@example.test", password: "olga-password-1", starterPack: true }) }),
    );
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/admin"));
    vi.unstubAllGlobals();
  });

  it.each([
    ["a blank name", "   "],
    ["a zero-width character", "Ol\u200Bga"],
    ["a control character", "Ol\u0007ga"],
    ["a name of 41 emoji (82 characters)", "\u{1F3B9}".repeat(41)],
  ])("does not send %s", async (_case, value) => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => answer(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<SetupWizard />);
    await user.type(screen.getByLabelText(/Setup token/), TOKEN);
    await user.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Name" }), { target: { value } });
    await user.type(screen.getByRole("textbox", { name: "Email" }), "olga@example.test");
    await user.type(screen.getByLabelText(/^Password/), "olga-password-1");
    await user.type(screen.getByLabelText(/Repeat password/), "olga-password-1");
    await user.click(screen.getByRole("button", { name: "Create owner" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please check name, email address and password.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it.each([
    [403, "wrong-token", "The setup token is not correct."],
    [429, "locked", "Too many attempts. Please wait a moment and try again."],
    [404, "closed", "This instance is already set up."],
  ])("explains a refused token (%s)", async (status, error, message) => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => answer(status, { error })));
    renderWithLocale(<SetupWizard />);
    await user.type(screen.getByLabelText(/Setup token/), "wrong");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("has no axe violations", async () => {
    const { container } = renderWithLocale(<SetupWizard />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("setup notices", () => {
  it("tell visitors that the instance is being set up", () => {
    renderWithLocale(<SetupPending />);
    expect(screen.getByRole("heading", { name: "This instance is being set up" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to setup" })).toHaveAttribute("href", "/setup");
  });

  it("tell the operator what SETUP_TOKEN needs", () => {
    renderWithLocale(<SetupTokenMissing state="short-token" />);
    expect(screen.getByText(/at least 32 random characters/)).toBeInTheDocument();
  });
});
