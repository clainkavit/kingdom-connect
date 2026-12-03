import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminOpportunitiesApi, OpportunityRow } from "@/lib/admin-opportunities";
import { AdminOpportunities } from "./admin-opportunities";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const row: OpportunityRow = {
  id: "o1",
  title: "Clinic Nurse",
  type: "job",
  poster: "Mwanza Health Ltd",
  status: "hidden",
  postedAt: new Date("2026-11-28T09:00:00+03:00"),
  closingOn: "2026-12-20",
};

const fakeApi = (over: Partial<AdminOpportunitiesApi> = {}): AdminOpportunitiesApi => ({
  list: vi.fn().mockResolvedValue({ rows: [row], total: 1 }),
  ...over,
});

async function show(api: AdminOpportunitiesApi) {
  await act(async () => {
    render(<AdminOpportunities api={api} />);
  });
}

describe("AdminOpportunities (A22, O28)", () => {
  it("opens on Member posts, with each row's type, poster, status and dates, linking to the post", async () => {
    const api = fakeApi();
    await show(api);
    expect(api.list).toHaveBeenCalledWith("member", "", 0);
    expect(screen.getByRole("tab", { name: "Member posts" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    const link = screen.getByRole("link", { name: /Clinic Nurse/ });
    expect(link.getAttribute("href")).toBe("/moderation/o1");
    expect(link.textContent).toContain("Hidden after a report");
    expect(link.textContent).toContain(
      "Job · Mwanza Health Ltd · Posted 28 November 2026 · Closes 20 December 2026",
    );
  });

  it("switches to Admin posts, whose rows open their responses (O29), and Public listings", async () => {
    const api = fakeApi();
    await show(api);
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Admin posts" })));
    expect(api.list).toHaveBeenLastCalledWith("admin", "", 0);
    expect(screen.getByRole("link", { name: /Clinic Nurse/ }).getAttribute("href")).toBe(
      "/opportunities/o1/responses",
    );
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Public listings" })));
    expect(api.list).toHaveBeenLastCalledWith("public", "", 0);
  });

  it("searches by title as typing pauses", async () => {
    vi.useFakeTimers();
    const api = fakeApi();
    await show(api);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Search by title"), { target: { value: "nurse" } });
      vi.advanceTimersByTime(400);
    });
    expect(api.list).toHaveBeenLastCalledWith("member", "nurse", 0);
  });

  it("pages 20 at a time", async () => {
    const api = fakeApi({ list: vi.fn().mockResolvedValue({ rows: [row], total: 41 }) });
    await show(api);
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    expect(api.list).toHaveBeenLastCalledWith("member", "", 1);
  });

  it("says when a tab is empty", async () => {
    await show(fakeApi({ list: vi.fn().mockResolvedValue({ rows: [], total: 0 }) }));
    expect(screen.getByText("No opportunities here")).toBeTruthy();
  });
});
