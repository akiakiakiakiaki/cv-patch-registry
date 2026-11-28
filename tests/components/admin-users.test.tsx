import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserAdminList } from "@/components/admin/UserAdminList";
import { I18nProvider } from "@/i18n/provider";
import { forgetPasswordGrant } from "@/lib/auth/password-grant-client";
import type { UserAdminItem } from "@/lib/users/user-admin";

const base = { emailVerified: false, image: null, active: true, createdAt: "2026-11-27T10:00:00.000Z", isSelf: false, canManage: true, canChangeRole: true };
const items: UserAdminItem[] = [
  { ...base, id: "me", name: "Me", email: "me@example.test", role: "owner", emailVerified: true, isSelf: true, canManage: false, canChangeRole: false },
  { ...base, id: "ada", name: "Ada", email: "ada@example.test", role: "admin" },
  { ...base, id: "uwe", name: "Uwe", email: "uwe@example.test", role: "user" },
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
function renderList(list: UserAdminItem[] = items) {
  return render(
    <I18nProvider locale="en">
      <UserAdminList items={list} email="me@example.test" />
    </I18nProvider>,
  );
}
const rowOf = (name: string) => screen.getAllByRole("row").find((row) => row.getAttribute("data-user") === name)!;

beforeEach(() => forgetPasswordGrant());
afterEach(() => vi.unstubAllGlobals());

const PASSWORD = "owner-password";

/** The server: checks the password (grant "g1"), and answers the other calls with `answer`. */
function serverAnswering(answer: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/account/confirm-password") {
      const { password } = JSON.parse(String(init?.body)) as { password: string };
      return password === PASSWORD ? json({ grant: "g1", expiresAt: Date.now() + 15 * 60_000 }) : json({ error: "wrong-password" }, 403);
    }
    return answer(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function enterPassword(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, password = PASSWORD) {
  await user.type(within(dialog).getByLabelText(/Your password/), password);
}

describe("user management list", () => {
  it("shows the owner and the own account read-only", () => {
    renderList();
    const me = rowOf("me");
    expect(within(me).getByText("you")).toBeInTheDocument();
    expect(within(me).getByText("Owner")).toBeInTheDocument();
    expect(within(me).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(me).getByRole("switch", { name: "Me active (off: deactivated)" })).toBeDisabled();
    expect(within(me).getByRole("switch", { name: "Email of Me confirmed" })).toBeDisabled();
  });

  it("deactivates an account and confirms an email address once the server agrees", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => json(JSON.parse(String(init?.body))));
    vi.stubGlobal("fetch", fetchMock);
    renderList();
    const active = screen.getByRole("switch", { name: "Uwe active (off: deactivated)" });
    await user.click(active);
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/users/uwe", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ active: false }) }));
    await waitFor(() => expect(active).not.toBeChecked());

    const verified = screen.getByRole("switch", { name: "Email of Uwe confirmed" });
    await user.click(verified);
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/users/uwe", expect.objectContaining({ body: JSON.stringify({ emailVerified: true }) }));
    await waitFor(() => expect(verified).toBeChecked());
  });

  it("changes roles for the owner after the password, once per few minutes, and keeps the role when saving fails", async () => {
    const user = userEvent.setup();
    const fetchMock = serverAnswering(() => json({ role: "admin" }));
    renderList();
    await user.click(within(rowOf("uwe")).getByRole("combobox", { name: "Role of Uwe" }));
    await user.click(await screen.findByRole("option", { name: "Admin" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm with your password" });
    expect(dialog).toHaveTextContent("Changing a role needs your password.");
    await enterPassword(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "OK" }));
    await waitFor(() => expect(within(rowOf("uwe")).getByRole("combobox", { name: "Role of Uwe" })).toHaveTextContent("Admin"));
    const roleCall = fetchMock.mock.calls.find(([url]) => url === "/api/admin/users/uwe")!;
    expect(new Headers(roleCall[1]?.headers).get("x-password-grant")).toBe("g1");

    // The password was checked a moment ago: no second dialog.
    serverAnswering(() => json({ error: "forbidden" }, 403));
    await user.click(within(rowOf("ada")).getByRole("combobox", { name: "Role of Ada" }));
    await user.click(await screen.findByRole("option", { name: "User" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The change for Ada could not be saved.");
    expect(screen.queryByRole("dialog", { name: "Confirm with your password" })).not.toBeInTheDocument();
    expect(within(rowOf("ada")).getByRole("combobox", { name: "Role of Ada" })).toHaveTextContent("Admin");
  });

  it("keeps the role when the password is wrong", async () => {
    const user = userEvent.setup();
    const fetchMock = serverAnswering(() => json({ role: "admin" }));
    renderList();
    await user.click(within(rowOf("uwe")).getByRole("combobox", { name: "Role of Uwe" }));
    await user.click(await screen.findByRole("option", { name: "Admin" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm with your password" });
    await enterPassword(user, dialog, "guess");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(await screen.findByText("The password is not correct. Nothing has been changed.")).toBeInTheDocument();
    expect(within(rowOf("uwe")).getByRole("combobox", { name: "Role of Uwe" })).toHaveTextContent("User");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/account/confirm-password"]);
  });

  it("shows roles as text where they cannot be changed", () => {
    renderList(items.map((item) => ({ ...item, canChangeRole: false })));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(rowOf("ada")).getByText("Admin")).toBeInTheDocument();
  });

  it("deletes an account for good only once it is deactivated, after confirming", async () => {
    const user = userEvent.setup();
    const fetchMock = serverAnswering((_url, init) => (init?.method === "DELETE" ? new Response(null, { status: 204 }) : json(JSON.parse(String(init?.body)))));
    renderList();
    expect(within(rowOf("me")).queryByRole("button", { name: /Delete the account/ })).not.toBeInTheDocument();
    const remove = within(rowOf("uwe")).getByRole("button", { name: "Delete the account of Uwe for good" });
    expect(remove).toBeDisabled();

    await user.click(screen.getByRole("switch", { name: "Uwe active (off: deactivated)" }));
    await waitFor(() => expect(remove).toBeEnabled());
    await user.click(remove);
    const dialog = await screen.findByRole("dialog", { name: "Delete account for good?" });
    expect(dialog).toHaveTextContent("Uwe (uwe@example.test) first gets an email with all stored data");
    expect(within(dialog).getByRole("button", { name: "Delete for good" })).toBeDisabled();
    await enterPassword(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "Delete for good" }));

    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/users/uwe", expect.objectContaining({ method: "DELETE", headers: { "x-password-grant": "g1" } }));
    expect(await screen.findByText("The account of Uwe has been deleted. Its data was emailed to uwe@example.test.")).toBeInTheDocument();
    expect(screen.getAllByRole("row").some((row) => row.getAttribute("data-user") === "uwe")).toBe(false);
  });

  it("keeps the account and says why when the data mail could not be sent", async () => {
    const user = userEvent.setup();
    serverAnswering(() => json({ error: "mail-failed" }, 502));
    renderList(items.map((item) => (item.id === "uwe" ? { ...item, active: false } : item)));
    await user.click(within(rowOf("uwe")).getByRole("button", { name: "Delete the account of Uwe for good" }));
    const dialog = await screen.findByRole("dialog");
    await enterPassword(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "Delete for good" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be sent to Uwe, so nothing has been deleted");
    expect(rowOf("uwe")).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = renderList();
    expect(await axe(container)).toHaveNoViolations();
  });
});
