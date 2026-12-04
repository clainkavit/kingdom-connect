import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toDetail, type MemberDetail, type MemberRow, type MembersApi } from "@/lib/members";
import { MemberScreen, MembersList, MembersTabs } from "./members";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const row: MemberRow = {
  memberId: "m1",
  name: "Asha Mwakalinga",
  username: "asha",
  status: "approved",
  level: 1,
  regionEn: "Mwanza",
  regionSw: "Mwanza",
  joinedAt: new Date("2026-11-20T09:00:00+03:00"),
};

const detail: MemberDetail = {
  memberId: "m1",
  name: "Asha Mwakalinga",
  username: "asha",
  status: "approved",
  postingPaused: false,
  level: 1,
  regionEn: "Mwanza",
  regionSw: "Mwanza",
  districtEn: "Ilemela",
  districtSw: "Ilemela",
  joinedAt: new Date("2026-11-20T09:00:00+03:00"),
  verifications: [
    {
      requestId: "r1",
      level: 1,
      business: false,
      status: "approved",
      reason: null,
      reviewer: "Members Desk",
      submittedAt: new Date("2026-11-20T09:00:00+03:00"),
      decidedAt: new Date("2026-11-21T09:00:00+03:00"),
    },
  ],
  reports: [
    {
      referenceNo: "KC-2026-000123",
      targetType: "profile",
      reason: "spam",
      status: "no_action",
      reportedAt: new Date("2026-11-25T09:00:00+03:00"),
    },
  ],
  actions: [],
};

const fakeApi = (over: Partial<MembersApi> = {}): MembersApi => ({
  search: vi.fn().mockResolvedValue({ rows: [row], total: 1 }),
  member: vi.fn().mockResolvedValue(detail),
  contact: vi.fn().mockResolvedValue({ phone: "+255713000901", email: "asha@test.invalid" }),
  suspend: vi.fn().mockResolvedValue("ok"),
  liftPostingPause: vi.fn().mockResolvedValue("ok"),
  reinstate: vi.fn().mockResolvedValue("ok"),
  ...over,
});

const click = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
};

describe("MembersList (A09, R32)", () => {
  it("lists members with their status, level, region and joined date, each opening the member", async () => {
    const api = fakeApi();
    await act(async () => {
      render(<MembersList api={api} />);
    });
    expect(api.search).toHaveBeenCalledWith("", null, 0);
    const link = screen.getByRole("link", { name: /Asha Mwakalinga · @asha/ });
    expect(link.getAttribute("href")).toBe("/members/m1");
    expect(link.textContent).toContain("Verified · Level 1: Verified member · Mwanza · Joined");
    expect(screen.getByText("1 member")).toBeTruthy();
  });

  it("searches as typing pauses and filters by status", async () => {
    vi.useFakeTimers();
    const api = fakeApi();
    await act(async () => {
      render(<MembersList api={api} />);
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Search by name or username"), {
        target: { value: "asha" },
      });
      vi.advanceTimersByTime(400);
    });
    expect(api.search).toHaveBeenLastCalledWith("asha", null, 0);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Status"), { target: { value: "suspended" } });
    });
    expect(api.search).toHaveBeenLastCalledWith("asha", "suspended", 0);
  });

  it("pages 20 at a time", async () => {
    const api = fakeApi({ search: vi.fn().mockResolvedValue({ rows: [row], total: 45 }) });
    await act(async () => {
      render(<MembersList api={api} />);
    });
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
    await click("Next");
    expect(api.search).toHaveBeenLastCalledWith("", null, 1);
  });

  it("says when nothing matches", async () => {
    const api = fakeApi({ search: vi.fn().mockResolvedValue({ rows: [], total: 0 }) });
    await act(async () => {
      render(<MembersList api={api} />);
    });
    expect(screen.getByText("No member matches")).toBeTruthy();
  });
});

describe("MembersTabs (A09, A10)", () => {
  it("opens on Members and switches to Investors", async () => {
    await act(async () => {
      render(<MembersTabs members={<p>members here</p>} investors={<p>investors here</p>} />);
    });
    expect(screen.getByRole("tab", { name: "Members" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("members here")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Investors" })));
    expect(screen.getByText("investors here")).toBeTruthy();
  });
});

describe("MemberScreen (A09, R32)", () => {
  async function open(api: MembersApi) {
    await act(async () => {
      render(<MemberScreen memberId="m1" api={api} />);
    });
  }

  it("shows the account, verification history with a link to the record, and reports", async () => {
    await open(fakeApi());
    expect(screen.getByRole("heading", { name: "Asha Mwakalinga" })).toBeTruthy();
    expect(screen.getByText("Ilemela, Mwanza")).toBeTruthy();
    expect(screen.getByText("Identity · Approved")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open verification record" }).getAttribute("href"),
    ).toBe("/verification/r1");
    expect(screen.getByText(/KC-2026-000123 · Spam · No action/)).toBeTruthy();
  });

  it("hides phone and email until Show contact is pressed", async () => {
    const api = fakeApi();
    await open(api);
    expect(screen.queryByText("+255713000901")).toBeNull();
    expect(api.contact).not.toHaveBeenCalled();
    await click("Show contact");
    expect(api.contact).toHaveBeenCalledWith("m1");
    expect(screen.getByText("+255713000901")).toBeTruthy();
    expect(screen.getByText("asha@test.invalid")).toBeTruthy();
  });

  it("suspends posting with a note and a message to the member", async () => {
    const api = fakeApi();
    await open(api);
    await click("Suspend posting");
    await click("Confirm decision");
    expect(screen.getByText("Write a note.")).toBeTruthy();
    expect(api.suspend).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Note for staff (required)"), {
      target: { value: "Fake job posts" },
    });
    fireEvent.change(screen.getByLabelText("Message to the member (required)"), {
      target: { value: "Your posting is paused." },
    });
    await click("Confirm decision");
    expect(api.suspend).toHaveBeenCalledWith(
      "m1",
      "suspend_posting",
      "Fake job posts",
      "Your posting is paused.",
    );
    expect(screen.getByText("Saved. The member was told by notification.")).toBeTruthy();
  });

  it("offers Reinstate account for a suspended member, and no suspend", async () => {
    const api = fakeApi({ member: vi.fn().mockResolvedValue({ ...detail, status: "suspended" }) });
    await open(api);
    expect(screen.queryByRole("button", { name: "Suspend account" })).toBeNull();
    await click("Reinstate account");
    fireEvent.change(screen.getByLabelText("Note (required)"), {
      target: { value: "Appeal upheld" },
    });
    await click("Confirm decision");
    expect(api.reinstate).toHaveBeenCalledWith("m1", "Appeal upheld");
  });

  it("says when the member is not found", async () => {
    await open(fakeApi({ member: vi.fn().mockResolvedValue(null) }));
    expect(screen.getByText("This member was not found.")).toBeTruthy();
  });
});

describe("toDetail", () => {
  it("reads the database shape", () => {
    const d = toDetail({
      member_id: "m1",
      full_name: null,
      username: "asha",
      status: "approved",
      posting_paused: true,
      level: 2,
      joined_at: "2026-11-20T06:00:00Z",
      verifications: [{ request_id: "r2", level: 2, business: true, status: "pending" }],
      reports: null,
      actions: [],
    });
    expect(d.name).toBe("");
    expect(d.postingPaused).toBe(true);
    expect(d.verifications[0]).toMatchObject({ requestId: "r2", business: true, reason: null });
    expect(d.reports).toEqual([]);
  });
});
