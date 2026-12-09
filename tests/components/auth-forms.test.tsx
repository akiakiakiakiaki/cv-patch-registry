import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth-forms/AuthForm";
import { AccountLinks } from "@/components/account-links/AccountLinks";
import { I18nProvider } from "@/i18n/provider";
import { guestTransferPendingFor } from "@/lib/storage/guest-transfer";

const signUpEmail = vi.fn();
const signInEmail = vi.fn();
const signOut = vi.fn();
const useSession = vi.fn();
const push = vi.fn();

vi.mock("@/lib/auth/client", () => ({
  authClient: {
    signUp: { email: (...args: unknown[]) => signUpEmail(...args) },
    signIn: { email: (...args: unknown[]) => signInEmail(...args) },
    signOut: (...args: unknown[]) => signOut(...args),
    useSession: () => useSession(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function renderWithLocale(node: React.ReactNode) {
  return render(<I18nProvider locale="en">{node}</I18nProvider>);
}

beforeEach(() => {
  signUpEmail.mockResolvedValue({ data: {}, error: null });
  signInEmail.mockResolvedValue({ data: {}, error: null });
  useSession.mockReturnValue({ data: null, isPending: false });
});

describe("AuthForm", () => {
  it("signs in with email and password and returns to the start page", async () => {
    const user = userEvent.setup();
    renderWithLocale(<AuthForm mode="login" />);

    await user.type(screen.getByLabelText(/^Email/), "player@example.test");
    await user.type(screen.getByLabelText(/^Password/), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(signInEmail).toHaveBeenCalledWith({ email: "player@example.test", password: "correct-horse-battery" });
  });

  it("explains that a sign-in is blocked until the email is verified", async () => {
    const user = userEvent.setup();
    signInEmail.mockResolvedValue({ data: null, error: { status: 403, message: "blocked" } });
    renderWithLocale(<AuthForm mode="login" />);

    await user.type(screen.getByLabelText(/^Email/), "player@example.test");
    await user.type(screen.getByLabelText(/^Password/), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Please verify your email address first.");
    expect(push).not.toHaveBeenCalled();
  });

  it("creates an account and navigates when verification is off", async () => {
    const user = userEvent.setup();
    // Without verification the server answers with the new account and its session.
    signUpEmail.mockResolvedValueOnce({ data: { token: "session", user: { id: "u1" } }, error: null });
    renderWithLocale(<AuthForm mode="register" />);

    await user.type(screen.getByLabelText(/^Name/), "Player");
    await user.type(screen.getByLabelText(/^Email/), "player@example.test");
    await user.type(screen.getByLabelText(/^Password/), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/?welcome=1"));
    expect(signUpEmail).toHaveBeenCalledWith({
      name: "Player",
      email: "player@example.test",
      password: "correct-horse-battery",
      callbackURL: "/?welcome=1",
    });
  });

  it("marks this browser's guest patches for the new account, but not after a failed registration", async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    signUpEmail.mockResolvedValueOnce({ data: null, error: { status: 422 } });
    renderWithLocale(<AuthForm mode="register" />);
    await user.type(screen.getByLabelText(/^Name/), "Player");
    await user.type(screen.getByLabelText(/^Email/), "Player@Example.test");
    await user.type(screen.getByLabelText(/^Password/), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(signUpEmail).toHaveBeenCalledTimes(1));
    expect(guestTransferPendingFor("player@example.test")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/?welcome=1"));
    expect(guestTransferPendingFor("player@example.test")).toBe(true);
  });

  it("has no axe violations in login and register forms", async () => {
    const login = renderWithLocale(<AuthForm mode="login" />);
    expect(await axe(login.container)).toHaveNoViolations();
    login.unmount();

    const register = renderWithLocale(<AuthForm mode="register" />);
    expect(await axe(register.container)).toHaveNoViolations();
  });

  it("points to the privacy policy when registering, not when signing in", () => {
    const login = renderWithLocale(<AuthForm mode="login" />);
    expect(screen.queryByRole("link", { name: "privacy policy" })).not.toBeInTheDocument();
    login.unmount();

    renderWithLocale(<AuthForm mode="register" />);
    const link = screen.getByRole("link", { name: "privacy policy" });
    expect(link).toHaveAttribute("href", "/privacy");
    expect(link.parentElement).toHaveTextContent("How we handle your data is explained in the privacy policy.");
  });
});

describe("registering with a display name", () => {
  it("says while typing that a name is taken and does not send the form", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify({ available: !String(url).endsWith("name=Uwe") }))));
    renderWithLocale(<AuthForm mode="register" />);
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Uwe");
    expect(await screen.findByText("This name is already taken. Please choose another one.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    await user.type(screen.getByRole("textbox", { name: "Name" }), "2");
    expect(await screen.findByText("This name is free.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
    vi.unstubAllGlobals();
  });

  it.each([
    ["a blank name", "   "],
    ["a zero-width character", "No\u200Bra"],
    ["a control character", "No\u0007ra"],
    ["a name of 41 emoji (82 characters)", "\u{1F3B9}".repeat(41)],
  ])("does not send %s and says that the account could not be created", async (_case, value) => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ available: false, reason: "invalid" }))));
    renderWithLocale(<AuthForm mode="register" />);
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value } });
    await user.type(screen.getByRole("textbox", { name: "Email" }), "nora@example.test");
    await user.type(screen.getByLabelText(/Password/), "nora-password");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The account could not be created.");
    expect(signUpEmail).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it.each([
    ["a name that was taken meanwhile", 422, "NAME_TAKEN", "This name is already taken. Please choose another one."],
    ["a name the server refuses", 400, "INVALID_NAME", "The account could not be created."],
    ["an instance that is not set up", 403, "SETUP_REQUIRED", "Accounts can be created once the operator has finished the setup."],
  ])("explains %s", async (_case, status, code, message) => {
    const user = userEvent.setup();
    signUpEmail.mockResolvedValueOnce({ data: null, error: { status, code } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ available: true }))));
    renderWithLocale(<AuthForm mode="register" />);
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Nora");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "nora@example.test");
    await user.type(screen.getByLabelText(/Password/), "nora-password");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(push).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("AccountLinks", () => {
  it("offers sign-in and registration when logged out", () => {
    renderWithLocale(<AccountLinks />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute("href", "/register");
  });

  it("shows the signed-in user with a menu that opens on hover and holds settings and sign-out", async () => {
    const user = userEvent.setup();
    useSession.mockReturnValue({ data: { user: { name: "Player", email: "player@example.test", role: "user" } }, isPending: false });
    renderWithLocale(<AccountLinks />);
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
    // The admin area is in the menu now, not in the header.
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();

    const account = screen.getByRole("button", { name: "Player" });
    await user.hover(account);
    expect(account).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/settings");
    expect(screen.queryByRole("menuitem", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Request deletion" })).not.toBeInTheDocument();
    await user.unhover(account);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await user.click(account);
    expect(await screen.findByRole("menuitem", { name: "Settings" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(account).toHaveFocus();

    await user.click(account);
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
  });

  it("offers admins the admin area in the menu", async () => {
    const user = userEvent.setup();
    useSession.mockReturnValue({ data: { user: { name: "Ada", email: "ada@example.test", role: "admin" } }, isPending: false });
    renderWithLocale(<AccountLinks />);
    await user.click(screen.getByRole("button", { name: "Ada" }));
    const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["Admin", "Settings", "Sign out"]);
    expect(screen.getByRole("menuitem", { name: "Admin" })).toHaveAttribute("href", "/admin");
  });

  it("shows the account's picture instead of the default icon", () => {
    useSession.mockReturnValue({ data: { user: { name: "Pia", email: "pia@example.test", role: "user", image: "/api/users/pia/avatar?v=1" } }, isPending: false });
    const { container } = renderWithLocale(<AccountLinks />);
    expect(container.querySelector("img")).toHaveAttribute("src", "/api/users/pia/avatar?v=1");
  });

  it("has no axe violations", async () => {
    const { container } = renderWithLocale(<AccountLinks />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
