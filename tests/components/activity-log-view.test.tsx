import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityLogView } from "@/components/admin/ActivityLogView";
import { I18nProvider } from "@/i18n/provider";
import type { ActivityItem } from "@/lib/activity/activity-log";

const item = (overrides: Partial<ActivityItem>): ActivityItem => ({
  id: "e1",
  category: "content",
  action: "patch.edit",
  actor: { id: "pia", name: "Pia", image: null, deleted: false },
  target: { type: "patch", id: "p1", name: "Acid" },
  startedAt: "2026-11-28T09:00:00.000Z",
  lastAt: "2026-11-28T09:20:00.000Z",
  count: 3,
  details: { "knob:tune": 96, "cable:o1>i1": "added", _more: 2 },
  ...overrides,
});

const items: ActivityItem[] = [
  item({}),
  item({ id: "e2", category: "security", action: "auth.sign-in", actor: null, target: null, count: 1, lastAt: "2026-11-28T08:00:00.000Z", startedAt: "2026-11-28T08:00:00.000Z", details: {} }),
  item({ id: "e3", category: "admin", action: "user.delete", actor: { id: "x", name: "", image: null, deleted: true }, target: { type: "user", id: "u", name: null }, count: 1, details: {} }),
];

function renderView(list: ActivityItem[] = items) {
  return render(
    <I18nProvider locale="en">
      <ActivityLogView initialItems={list} accounts={[{ id: "pia", name: "Pia" }]} />
    </I18nProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("activity log", () => {
  it("lists entries with account, action, what they concern and how many changes", () => {
    renderView();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Pia");
    expect(rows[0]).toHaveTextContent("Patch edited");
    expect(rows[0]).toHaveTextContent("Content");
    expect(rows[0]).toHaveTextContent("Acid");
    expect(rows[0]).toHaveTextContent("3 changes");
    expect(rows[1]).toHaveTextContent("Unknown");
    expect(rows[1]).toHaveTextContent("Signed in");
    expect(rows[2]).toHaveTextContent("Deleted user");
    expect(rows[2]).toHaveTextContent("deleted");
  });

  it("shows the last state of each changed element on demand", async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText("Knob tune: 96")).toBeInTheDocument();
    expect(screen.getByText("Cable o1>i1: added")).toBeInTheDocument();
    expect(screen.getByText("2 more not listed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide details" }));
    expect(screen.queryByText("Knob tune: 96")).not.toBeInTheDocument();
  });

  it("filters by category and account, and loads older entries", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: [item({ id: "f1", action: "patch.create", details: {} })] })));
    vi.stubGlobal("fetch", fetchMock);
    renderView(Array.from({ length: 50 }, (_, index) => item({ id: `e${index}` })));
    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(await screen.findByRole("option", { name: "Security" }));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/activity?category=security", expect.anything());
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2));

    await user.click(screen.getByRole("combobox", { name: "Account" }));
    await user.click(await screen.findByRole("option", { name: "Pia" }));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/activity?category=security&actor=pia", expect.anything());
    expect(screen.queryByRole("button", { name: "Load older entries" })).not.toBeInTheDocument();
  });

  it("loads older entries after the last one shown", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: [item({ id: "old", action: "patch.create" })] })));
    vi.stubGlobal("fetch", fetchMock);
    renderView(Array.from({ length: 50 }, (_, index) => item({ id: `e${index}`, lastAt: `2026-11-28T09:${String(59 - index).padStart(2, "0")}:00.000Z` })));
    await user.click(screen.getByRole("button", { name: "Load older entries" }));
    expect(fetchMock).toHaveBeenCalledWith(`/api/admin/activity?before=${encodeURIComponent("2026-11-28T09:10:00.000Z")}&beforeId=e49`, expect.anything());
    expect(await screen.findByText("Patch created")).toBeInTheDocument();
    expect(within(screen.getAllByRole("row").at(-1)!).getByText("Patch created")).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = renderView();
    expect(await axe(container)).toHaveNoViolations();
  });
});
