import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StaffMessagesApi, StaffThread, StaffThreadSummary } from "@/lib/staff-messages";
import { StaffInbox, StaffThreadScreen } from "./staff-messages";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const summary = (over: Partial<StaffThreadSummary> = {}): StaffThreadSummary => ({
  threadId: "t1",
  memberName: "Neema Mushi",
  username: "neema",
  opportunityTitle: "Office assistant",
  responseStatus: "shortlisted",
  lastBody: "Yes, Monday works.",
  lastDeleted: false,
  lastFromMember: true,
  lastAt: new Date("2026-12-02T10:00:00+03:00"),
  unread: true,
  ...over,
});

const thread = (over: Partial<StaffThread> = {}): StaffThread => ({
  id: "t1",
  memberId: "m1",
  memberName: "Neema Mushi",
  username: "neema",
  opportunityId: "p1",
  opportunityTitle: "Office assistant",
  responseStatus: "new",
  canSend: true,
  messages: [
    {
      id: "s1",
      fromMember: false,
      staffName: "Asha Admin",
      body: "Can you start on Monday?",
      deleted: false,
      sentAt: new Date("2026-12-02T09:00:00+03:00"),
      attachments: [],
    },
    {
      id: "s2",
      fromMember: true,
      staffName: null,
      body: "Yes, Monday works.",
      deleted: false,
      sentAt: new Date("2026-12-02T10:00:00+03:00"),
      attachments: [],
    },
  ],
  ...over,
});

const fakeApi = (over: Partial<StaffMessagesApi> = {}): StaffMessagesApi => ({
  threads: vi.fn().mockResolvedValue([summary()]),
  unreadCount: vi.fn().mockResolvedValue(1),
  load: vi.fn().mockResolvedValue(thread()),
  send: vi.fn().mockResolvedValue("ok"),
  markRead: vi.fn().mockResolvedValue(undefined),
  fileLink: vi.fn().mockResolvedValue("https://files.test/a.pdf"),
  subscribe: vi.fn().mockReturnValue(() => undefined),
  ...over,
});

async function show(ui: React.ReactElement) {
  await act(async () => {
    render(ui);
  });
}

describe("StaffInbox (A24, O30)", () => {
  it("lists each thread with the member, the post, the response status and whether it waits", async () => {
    await show(<StaffInbox api={fakeApi()} />);
    const row = screen.getByRole("link", { name: "Neema Mushi, Unread" });
    expect(row.getAttribute("href")).toBe("/messages/t1");
    expect(row.textContent).toContain("About: Office assistant · Shortlisted");
    expect(row.textContent).toContain("Yes, Monday works.");
  });

  it("marks a last message sent by staff as Kingdom Connect", async () => {
    await show(
      <StaffInbox
        api={fakeApi({
          threads: vi
            .fn()
            .mockResolvedValue([
              summary({ lastFromMember: false, unread: false, lastBody: "Thank you." }),
            ]),
        })}
      />,
    );
    expect(screen.getByRole("link", { name: "Neema Mushi" }).textContent).toContain(
      "Kingdom Connect: Thank you.",
    );
  });

  it("says when there are no messages yet", async () => {
    await show(<StaffInbox api={fakeApi({ threads: vi.fn().mockResolvedValue([]) })} />);
    expect(screen.getByText("No messages yet")).toBeTruthy();
  });
});

describe("StaffThreadScreen (A25, O30)", () => {
  it("names the staff account behind each staff message and the member on theirs", async () => {
    const api = fakeApi();
    await show(<StaffThreadScreen id="t1" api={api} />);
    expect(screen.getByText(/Kingdom Connect · sent by Asha Admin/)).toBeTruthy();
    expect(screen.getByText("Yes, Monday works.").parentElement?.textContent).toContain(
      "Neema Mushi",
    );
    expect(api.markRead).toHaveBeenCalledWith("t1");
  });

  it("sends a message and reloads the thread", async () => {
    const api = fakeApi();
    await show(<StaffThreadScreen id="t1" api={api} />);
    fireEvent.change(screen.getByLabelText("Write a message"), {
      target: { value: "Please bring your certificates." },
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
    expect(api.send).toHaveBeenCalledWith("t1", "Please bring your certificates.", null);
    expect(api.load).toHaveBeenCalledTimes(2);
  });

  it("explains a message refused for contact details", async () => {
    await show(
      <StaffThreadScreen
        id="t1"
        api={fakeApi({ send: vi.fn().mockResolvedValue("contact_details") })}
      />,
    );
    fireEvent.change(screen.getByLabelText("Write a message"), {
      target: { value: "Call 0712 345 678" },
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
    expect(screen.getByRole("alert").textContent).toBe(
      "Remove phone numbers and email addresses. Contact details are never sent to members.",
    );
  });

  it("refuses a file that is not a PDF or an image before sending", async () => {
    const api = fakeApi();
    await show(<StaffThreadScreen id="t1" api={api} />);
    const zip = new File(["x"], "notes.zip", { type: "application/zip" });
    fireEvent.change(screen.getByLabelText("Attach a file"), { target: { files: [zip] } });
    expect(screen.getByRole("alert").textContent).toBe(
      "Only PDF and image files (JPEG, PNG, WebP) can be sent.",
    );
  });

  it("is read-only once the response is decided or withdrawn", async () => {
    await show(
      <StaffThreadScreen
        id="t1"
        api={fakeApi({
          load: vi.fn().mockResolvedValue(thread({ canSend: false, responseStatus: "declined" })),
        })}
      />,
    );
    expect(screen.queryByLabelText("Write a message")).toBeNull();
    expect(
      screen.getByText(
        "The response is no longer New or Shortlisted, so this conversation is read-only.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Response: Declined")).toBeTruthy();
  });

  it("says when the thread is not available", async () => {
    await show(
      <StaffThreadScreen id="t9" api={fakeApi({ load: vi.fn().mockResolvedValue(null) })} />,
    );
    expect(screen.getByText("Conversation not found")).toBeTruthy();
  });
});
