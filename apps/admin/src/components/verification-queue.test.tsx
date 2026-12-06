import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QueueItem, VerificationApi } from "@/lib/verification";
import { VerificationQueue } from "./verification-queue";

afterEach(cleanup);

const eat = (local: string) => new Date(`${local}+03:00`);
const now = () => eat("2026-11-10T12:00");

const item = (over: Partial<QueueItem>): QueueItem => ({
  id: "r1",
  kind: "member",
  businessName: null,
  submittedAt: eat("2026-11-10T09:00"),
  username: "test_applicant",
  fullName: "Test Applicant",
  suspectedDuplicate: false,
  ...over,
});

const api = (queue: VerificationApi["queue"]) => ({ queue }) as unknown as VerificationApi;

async function show(queue: VerificationApi["queue"]) {
  await act(async () => {
    render(<VerificationQueue api={api(queue)} now={now} />);
  });
}

describe("VerificationQueue (A02)", () => {
  it("says when nothing is waiting", async () => {
    await show(vi.fn().mockResolvedValue([]));
    expect(screen.getByText("Nothing waiting")).toBeTruthy();
  });

  it("lists applications oldest first with the queue size and the oldest age", async () => {
    await show(
      vi
        .fn()
        .mockResolvedValue([
          item({ id: "old", username: "first_in", submittedAt: eat("2026-11-07T09:00") }),
          item({ id: "new", username: "second_in" }),
        ]),
    );
    expect(screen.getByText("Oldest first. 2 waiting; the oldest has waited 3 days.")).toBeTruthy();
    const links = screen
      .getAllByRole("link")
      .map((l) => l.getAttribute("href"))
      .filter((href) => href?.startsWith("/verification/"));
    expect(links).toEqual(["/verification/old", "/verification/new"]);
    expect(screen.getByRole("link", { name: /@first_in \u00b7/ }).getAttribute("href")).toBe(
      "/verification/old",
    );
  });

  it("lists Level 2 and Level 3 business requests by business name, each opening the business review", async () => {
    await show(
      vi
        .fn()
        .mockResolvedValue([
          item({ id: "b2", kind: "business", businessName: "Asha Traders" }),
          item({ id: "b3", kind: "poster", businessName: "Pendo Supplies" }),
          item({ id: "b4", kind: "renewal", businessName: "Mlima Builders" }),
        ]),
    );
    expect(screen.getByText("Pendo Supplies")).toBeTruthy();
    expect(
      within(screen.getByRole("list")).getAllByText(/Business, Level 3/).length,
    ).toBeGreaterThan(0);
    expect(
      within(screen.getByRole("list")).getAllByText(/Business, Level 2/).length,
    ).toBeGreaterThan(0);
    expect(
      within(screen.getByRole("list")).getAllByText(/Business, licence renewal/).length,
    ).toBeGreaterThan(0);
    const links = screen
      .getAllByRole("link")
      .map((l) => l.getAttribute("href"))
      .filter((href) => href?.startsWith("/verification/"));
    expect(links).toEqual([
      "/verification/business/b2",
      "/verification/business/b3",
      "/verification/business/b4",
    ]);
  });

  it("warns about applications that waited 2 working days", async () => {
    await show(
      vi
        .fn()
        .mockResolvedValue([
          item({ id: "late", submittedAt: eat("2026-11-06T16:00") }),
          item({ id: "fresh" }),
        ]),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "1 application has waited 2 working days or more. Review it first.",
    );
    expect(screen.getAllByText("Over 2 working days")).toHaveLength(1);
  });

  it("marks a suspected duplicate", async () => {
    await show(vi.fn().mockResolvedValue([item({ suspectedDuplicate: true })]));
    expect(screen.getByText("Suspected duplicate")).toBeTruthy();
  });

  it("offers a retry when the queue cannot load", async () => {
    const queue = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    await show(queue);
    expect(screen.getByText(/couldn't load the queue/)).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(screen.getByText("Nothing waiting")).toBeTruthy();
  });

  it("filters the queue by kind, each with its count (U06)", async () => {
    await show(
      vi.fn().mockResolvedValue([
        item({ id: "m1", username: "member_one" }),
        item({
          id: "b1",
          kind: "business",
          businessName: "Swai Tax Services",
          username: "grace",
        }),
        item({ id: "p1", kind: "poster", businessName: "Mollel Uniforms", username: "rehema" }),
      ]),
    );
    expect(screen.getByRole("radio", { name: /^All.*3$/, checked: true })).toBeTruthy();
    await act(async () =>
      fireEvent.click(screen.getByRole("radio", { name: "Business, Level 2 · 1" })),
    );
    expect(screen.getByText("Swai Tax Services")).toBeTruthy();
    expect(screen.queryByText("Mollel Uniforms")).toBeNull();
    expect(screen.queryByText("Test Applicant")).toBeNull();
  });
});
