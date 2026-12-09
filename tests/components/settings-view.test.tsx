import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { SettingsView } from "@/components/settings/SettingsView";
import { I18nProvider } from "@/i18n/provider";

const useSession = vi.fn();
const refetch = vi.fn();
const updateUser = vi.fn();
const changePassword = vi.fn();
const signOut = vi.fn();
const listSessions = vi.fn();
const revokeSession = vi.fn();
const revokeOtherSessions = vi.fn();

vi.mock("@/lib/auth/client", () => ({
  authClient: {
    useSession: () => useSession(),
    updateUser: (...args: unknown[]) => updateUser(...args),
    changePassword: (...args: unknown[]) => changePassword(...args),
    signOut: (...args: unknown[]) => signOut(...args),
    listSessions: () => listSessions(),
    revokeSession: (...args: unknown[]) => revokeSession(...args),
    revokeOtherSessions: () => revokeOtherSessions(),
  },
}));

const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
// The real cropper needs a decoded image and layout; this one reports a fixed square right away.
vi.mock("react-easy-crop", () => ({
  default: ({ onCropComplete }: { onCropComplete: (area: unknown, pixels: unknown) => void }) => {
    // Once, like the real one after loading the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => onCropComplete({}, { x: 10, y: 20, width: 300, height: 300 }), []);
    return <div data-testid="cropper" />;
  },
}));
const cropToAvatar = vi.fn();
vi.mock("@/components/settings/crop-image", () => ({ cropToAvatar: (...args: unknown[]) => cropToAvatar(...args) }));

const fetchMock = vi.fn();

function signedIn(user: Partial<{ name: string; email: string; role: string; image: string | null; showNameOnPublicPatches: boolean }> = {}) {
  useSession.mockReturnValue({
    data: { user: { name: "Pia", email: "pia@example.test", role: "user", image: null, showNameOnPublicPatches: true, ...user }, session: { token: "this" } },
    refetch,
  });
}

function renderView() {
  return render(
    <I18nProvider locale="en">
      <SettingsView />
    </I18nProvider>,
  );
}

beforeEach(() => {
  signedIn();
  updateUser.mockResolvedValue({ data: {}, error: null });
  changePassword.mockResolvedValue({ data: {}, error: null });
  cropToAvatar.mockResolvedValue(new Blob(["jpeg"], { type: "image/jpeg" }));
  listSessions.mockResolvedValue({
    data: [
      { token: "phone", userAgent: IPHONE_SAFARI, ipAddress: "203.0.113.7", createdAt: "2026-11-20T08:00:00.000Z" },
      { token: "this", userAgent: MAC_CHROME, ipAddress: "198.51.100.2", createdAt: "2026-11-28T09:00:00.000Z" },
    ],
    error: null,
  });
  revokeSession.mockResolvedValue({ data: {}, error: null });
  revokeOtherSessions.mockResolvedValue({ data: {}, error: null });
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/account/privacy") return new Response(String(init?.body));
    if (url.startsWith("/api/account/name-available")) {
      const name = new URL(url, "http://localhost").searchParams.get("name");
      return new Response(JSON.stringify({ available: name?.toLowerCase() !== "ada" }));
    }
    return url === "/api/account/avatar" && init?.method === "POST"
      ? new Response(JSON.stringify({ image: "/api/users/pia/avatar?v=2" }), { status: 201 })
      : new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetchMock);
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("settings", () => {
  it("change the display name", async () => {
    const user = userEvent.setup();
    renderView();
    const field = screen.getByRole("textbox", { name: "Display name" });
    expect(field).toHaveValue("Pia");
    expect(screen.getByRole("button", { name: "Save name" })).toBeDisabled();
    await user.clear(field);
    await user.type(field, "  Pia Patch  ");
    expect(screen.getByText("Checking whether the name is free …")).toBeInTheDocument();
    expect(await screen.findByText("This name is free.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(updateUser).toHaveBeenCalledWith({ name: "Pia Patch" });
    expect(await screen.findByText("Your name has been saved.")).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  it("check while typing whether the name is free, and refuse a taken one", async () => {
    const user = userEvent.setup();
    renderView();
    const field = screen.getByRole("textbox", { name: "Display name" });
    await user.clear(field);
    await user.type(field, "ADA");
    expect(await screen.findByText("This name is already taken. Please choose another one.")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Save name" })).toBeDisabled();
    // Only the text after the last pause is checked.
    const checked = fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith("/api/account/name-available"));
    expect(checked).toEqual(["/api/account/name-available?name=ADA"]);

    // Taken in the meantime: the server says so when saving.
    await user.clear(field);
    await user.type(field, "Pia 2");
    await screen.findByText("This name is free.");
    updateUser.mockResolvedValueOnce({ data: null, error: { code: "NAME_TAKEN" } });
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findAllByText("This name is already taken. Please choose another one.")).not.toHaveLength(0);
  });

  it("say that the name could not be saved when the server refuses it as invalid", async () => {
    const user = userEvent.setup();
    updateUser.mockResolvedValueOnce({ data: null, error: { status: 400, code: "INVALID_NAME" } });
    renderView();
    const field = screen.getByRole("textbox", { name: "Display name" });
    await user.clear(field);
    await user.type(field, "Pia 2");
    await screen.findByText("This name is free.");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByText("The name could not be saved.")).toBeInTheDocument();
  });

  it.each([
    ["a blank name", "   "],
    ["a zero-width character", "Pi\u200Ba P"],
    ["a control character", "Pi\u0007a P"],
    ["a name of 41 emoji (82 characters)", "\u{1F3B9}".repeat(41)],
  ])("mark %s as invalid and do not save it", (_case, value) => {
    renderView();
    const field = screen.getByRole("textbox", { name: "Display name" });
    fireEvent.change(field, { target: { value } });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Save name" })).toBeDisabled();
  });

  it("change the password and sign out other devices", async () => {
    const user = userEvent.setup();
    const { container } = renderView();
    await user.type(screen.getByLabelText("Current password"), "old-password");
    await user.type(screen.getByLabelText("New password"), "new-password-1");
    await user.type(screen.getByLabelText("Repeat password"), "new-password-2");
    expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled();

    await user.clear(screen.getByLabelText("Repeat password"));
    await user.type(screen.getByLabelText("Repeat password"), "new-password-1");
    changePassword.mockResolvedValueOnce({ data: null, error: { code: "INVALID_PASSWORD" } });
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("The current password is not correct.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(changePassword).toHaveBeenLastCalledWith({ currentPassword: "old-password", newPassword: "new-password-1", revokeOtherSessions: true });
    expect(await screen.findByText(/Your password has been changed/)).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    // The form names its account for browsers and password managers.
    expect(container.querySelector('form input[autocomplete="username"]')).toHaveValue("pia@example.test");
  });

  it("upload a picture after choosing the part to show", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole("button", { name: "Remove picture" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Upload picture"), { target: { files: [new File(["png"], "me.png", { type: "image/png" })] } });
    const dialog = await screen.findByRole("dialog", { name: "Choose the part to show" });
    expect(within(dialog).getByRole("slider", { name: "Zoom" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save picture" }));

    expect(cropToAvatar).toHaveBeenCalledWith("blob:picture", { x: 10, y: 20, width: 300, height: 300 });
    expect(await screen.findByText("Your picture has been saved.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls.find(([target]) => target === "/api/account/avatar") as [string, RequestInit];
    expect(url).toBe("/api/account/avatar");
    expect(init.body).toBeInstanceOf(Blob);
    expect(refetch).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("show the picture and remove it again", async () => {
    const user = userEvent.setup();
    signedIn({ image: "/api/users/pia/avatar?v=1" });
    const { container } = renderView();
    expect(container.querySelector("img")).toHaveAttribute("src", "/api/users/pia/avatar?v=1");
    expect(screen.getByRole("button", { name: "Change picture" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove picture" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/account/avatar", expect.objectContaining({ method: "DELETE" }));
    expect(await screen.findByText("Your picture has been removed.")).toBeInTheDocument();
  });

  it("say when there is no storage left for the picture", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: "quota" }), { status: 409 }));
    renderView();
    fireEvent.change(screen.getByLabelText("Upload picture"), { target: { files: [new File(["png"], "me.png", { type: "image/png" })] } });
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save picture" }));
    expect(await screen.findByText("There is not enough storage left in your account for the picture.")).toBeInTheDocument();
  });

  it("let a user ask for deletion: confirmed, sent, signed out", async () => {
    const user = userEvent.setup();
    const view = renderView();
    await user.click(screen.getByRole("button", { name: "Request deletion" }));
    const dialog = await screen.findByRole("dialog", { name: "Request deletion of your account?" });
    expect(dialog).toHaveTextContent("deactivated right away");
    signOut.mockImplementation(async () => useSession.mockReturnValue({ data: null, refetch }));
    await user.click(within(dialog).getByRole("button", { name: "Request deletion" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/account/deletion-request", expect.objectContaining({ method: "POST" }));
    expect(signOut).toHaveBeenCalled();
    view.rerender(
      <I18nProvider locale="en">
        <SettingsView />
      </I18nProvider>,
    );
    // The notice stays although signing out removed the sections.
    expect(await screen.findByRole("dialog", { name: "Deletion requested" })).toHaveTextContent("you have been signed out");
  });

  it("keep the account and say so when the deletion request could not be sent", async () => {
    const user = userEvent.setup();
    signOut.mockClear();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: "mail-failed" }), { status: 502 }));
    renderView();
    await user.click(screen.getByRole("button", { name: "Request deletion" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Request deletion" }));
    expect(await screen.findByRole("dialog", { name: "Request not sent" })).toHaveTextContent("stays as it is");
    expect(signOut).not.toHaveBeenCalled();
  });

  it("show the owner the deletion request inactive, and why", async () => {
    signedIn({ role: "owner" });
    const { container } = renderView();
    const button = screen.getByRole("button", { name: "Request deletion", hidden: true });
    expect(button).toBeDisabled();
    const inactive = button.closest("[data-inactive]")!;
    expect(inactive).toHaveAttribute("inert");
    expect(getComputedStyle(inactive).opacity).toBe("0.38");
    expect(screen.getByText(/As the owner you cannot ask for deletion/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("hide the own name on public patches, and offer all stored data for download", async () => {
    const user = userEvent.setup();
    renderView();
    const toggle = screen.getByRole("switch", { name: "Show my name and picture next to my public patches" });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(fetchMock).toHaveBeenCalledWith("/api/account/privacy", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ showNameOnPublicPatches: false }) }));
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(refetch).toHaveBeenCalled();
    const download = screen.getByRole("link", { name: "Download my data" });
    expect(download).toHaveAttribute("href", "/api/account/data-export");
    expect(download).toHaveAttribute("download");
  });

  it("list the signed-in devices, this one first, and sign out others", async () => {
    const user = userEvent.setup();
    renderView();
    const devices = screen.getByRole("region", { name: "Signed-in devices" });
    const list = await within(devices).findByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Chrome on macOS");
    expect(items[0]).toHaveTextContent("This device");
    expect(items[1]).toHaveTextContent("Safari on iOS");
    expect(items[1]).toHaveTextContent("203.0.113.7");
    await user.click(within(items[1]!).getByRole("button", { name: /Sign out Safari on iOS/ }));
    expect(revokeSession).toHaveBeenCalledWith({ token: "phone" });
    await user.click(screen.getByRole("button", { name: "Sign out all other devices" }));
    expect(revokeOtherSessions).toHaveBeenCalled();
    expect(listSessions.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("lead from the side pane to each section with a smooth scroll and the focus", async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderView();
    const pane = screen.getByRole("navigation", { name: "Settings" });
    const links = within(pane).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Profile", "Password", "Privacy", "Signed-in devices", "Delete account"]);
    expect(links[0]).toHaveAttribute("aria-current", "page");

    await user.click(within(pane).getByRole("link", { name: "Signed-in devices" }));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(screen.getByRole("region", { name: "Signed-in devices" })).toHaveFocus();
    expect(within(pane).getByRole("link", { name: "Signed-in devices" })).toHaveAttribute("aria-current", "page");
    expect(links[0]).not.toHaveAttribute("aria-current");
    expect(window.location.hash).toBe("#devices");
    window.history.replaceState(null, "", "/");
  });

  it("have no axe violations", async () => {
    const { container } = renderView();
    expect(await axe(container)).toHaveNoViolations();
  });
});
