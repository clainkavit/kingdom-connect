import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminPostResponse, AdminPostResponsesApi } from "@/lib/admin-post-responses";
import { AdminPostResponses } from "./admin-post-responses";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const response = (over: Partial<AdminPostResponse> = {}): AdminPostResponse => ({
  id: "r1",
  memberId: "m1",
  name: "Neema Mushi",
  username: "neema",
  summary: "Accountant · Mwanza",
  kind: "application",
  note: "I have five years in bookkeeping.",
  attachmentPath: "m1/cv.pdf",
  status: "new",
  sentAt: new Date("2026-12-01T10:00:00+03:00"),
  threadId: "t1",
  ...over,
});

const fakeApi = (over: Partial<AdminPostResponsesApi> = {}): AdminPostResponsesApi => ({
  post: vi.fn().mockResolvedValue({ id: "p1", title: "Office assistant" }),
  responses: vi.fn().mockResolvedValue([response()]),
  setStatus: vi.fn().mockResolvedValue(true),
  markHired: vi.fn().mockResolvedValue(true),
  fileLink: vi.fn().mockResolvedValue("https://files.test/cv.pdf"),
  ...over,
});

async function show(api: AdminPostResponsesApi) {
  await act(async () => {
    render(<AdminPostResponses id="p1" api={api} />);
  });
}

const click = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })));

describe("AdminPostResponses (A23, O29)", () => {
  it("shows each response with the member, their summary, the note and the status", async () => {
    await show(fakeApi());
    expect(screen.getByRole("heading", { name: "Office assistant" })).toBeTruthy();
    expect(screen.getByText("Neema Mushi")).toBeTruthy();
    expect(screen.getByText("@neema · Accountant · Mwanza")).toBeTruthy();
    expect(screen.getByText("I have five years in bookkeeping.")).toBeTruthy();
    expect(screen.getByText("New", { exact: true })).toBeTruthy();
    expect(screen.getByText(/The member sees Kingdom Connect/)).toBeTruthy();
  });

  it("offers Shortlist and Decline on a new response, and reloads after acting", async () => {
    const api = fakeApi();
    await show(api);
    expect(screen.queryByRole("button", { name: "Mark as hired" })).toBeNull();
    await click("Shortlist");
    expect(api.setStatus).toHaveBeenCalledWith("r1", "shortlisted");
    expect(api.responses).toHaveBeenCalledTimes(2);
  });

  it("asks before declining, and does nothing when staff cancel", async () => {
    const api = fakeApi();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await show(api);
    await click("Decline");
    expect(confirm).toHaveBeenCalledWith("Decline this response? The member is told.");
    expect(api.setStatus).not.toHaveBeenCalled();
  });

  it("marks a shortlisted response hired after saying no rating follows", async () => {
    const api = fakeApi({
      responses: vi.fn().mockResolvedValue([response({ status: "shortlisted" })]),
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await show(api);
    expect(screen.queryByRole("button", { name: "Shortlist" })).toBeNull();
    await click("Mark as hired");
    expect(confirm.mock.calls[0]![0]).toMatch(/Admin posts do not lead to ratings/);
    expect(api.markHired).toHaveBeenCalledWith("r1");
  });

  it("offers no decision once a response is hired or declined", async () => {
    await show(
      fakeApi({
        responses: vi
          .fn()
          .mockResolvedValue([
            response({ status: "hired" }),
            response({ id: "r2", status: "declined", attachmentPath: null }),
          ]),
      }),
    );
    expect(screen.getByText("Hired", { exact: true })).toBeTruthy();
    expect(screen.getByText("Declined", { exact: true })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Shortlist|Decline|Mark as hired/ })).toBeNull();
  });

  it("opens the attached PDF through a short-lived link", async () => {
    const api = fakeApi();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await show(api);
    await click("Open the attached PDF");
    expect(api.fileLink).toHaveBeenCalledWith("m1/cv.pdf");
    expect(open).toHaveBeenCalledWith("https://files.test/cv.pdf", "_blank", "noopener");
  });

  it("links each response to its staff thread (O30)", async () => {
    await show(fakeApi());
    expect(screen.getByRole("link", { name: "Message the member" }).getAttribute("href")).toBe(
      "/messages/t1",
    );
  });

  it("says when the post is not an admin post", async () => {
    await show(fakeApi({ post: vi.fn().mockResolvedValue(null) }));
    expect(screen.getByText("This is not an admin post")).toBeTruthy();
    expect(screen.queryByText("Neema Mushi")).toBeNull();
  });

  it("says when a decision fails", async () => {
    await show(fakeApi({ setStatus: vi.fn().mockResolvedValue(false) }));
    await click("Shortlist");
    expect(screen.getByRole("alert").textContent).toBe(
      "That didn't work. Check your connection and try again.",
    );
  });
});
