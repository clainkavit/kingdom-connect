import "../test-router";
import { COMPUTER, PHONE, setWidth } from "../test-width";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionsApi } from "../lib/connections";
import type { DashboardApi, Welcome } from "../lib/dashboard";
import { DashboardScreen } from "./dashboard";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}));

afterEach(cleanup);

const welcome = (over: Partial<Welcome> = {}): Welcome => ({
  fullName: "Dash Member",
  region: { en: "Mwanza", sw: "Mwanza" },
  district: { en: "Ilemela", sw: "Ilemela" },
  level: 1,
  postingPaused: false,
  categories: [],
  businessName: null,
  ...over,
});

const fakeConnections = (over: Partial<ConnectionsApi> = {}) =>
  ({
    received: vi.fn().mockResolvedValue([]),
    sent: vi.fn().mockResolvedValue([]),
    answer: vi.fn().mockResolvedValue(true),
    ...over,
  }) as unknown as ConnectionsApi;

const fakeApi = (
  w: Welcome | null = welcome(),
  registrations: Awaited<ReturnType<DashboardApi["registrations"]>> = [],
): DashboardApi => ({
  welcome: vi.fn().mockResolvedValue(w),
  registrations: vi.fn().mockResolvedValue(registrations),
});

async function show(api: DashboardApi, connections: ConnectionsApi) {
  await act(async () => {
    render(
      <DashboardScreen api={api} connections={connections} today={new Date(2026, 10, 4, 9)} />,
    );
  });
}

describe("DashboardScreen (S08)", () => {
  it("shows the last data at once when Home is opened again, then refreshes it (U07)", async () => {
    await show(fakeApi(), fakeConnections());
    cleanup();
    const slow = fakeApi();
    slow.welcome = vi.fn(() => new Promise<Welcome | null>(() => undefined));
    render(
      <DashboardScreen
        api={slow}
        connections={fakeConnections()}
        today={new Date(2026, 10, 4, 9)}
      />,
    );
    expect(screen.getByRole("heading", { name: "Good morning, Dash" })).toBeTruthy();
    expect(slow.welcome).toHaveBeenCalledTimes(1);
  });

  it("refreshes the requests after answering one (U07)", async () => {
    const connections = fakeConnections({
      received: vi
        .fn()
        .mockResolvedValueOnce([
          {
            requestId: "q1",
            memberId: "m2",
            fullName: "Asking Person",
            headline: "Teacher",
            photoUrl: null,
            note: "We met on Sunday",
          },
        ])
        .mockResolvedValue([]),
    });
    await show(fakeApi(), connections);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Accept" })));
    expect(screen.queryByText("We met on Sunday")).toBeNull();
  });

  it("welcomes the member with the date and their location", async () => {
    await show(fakeApi(), fakeConnections());
    expect(screen.getByText("Good morning, Dash")).toBeTruthy();
    expect(screen.getByText("4 November 2026")).toBeTruthy();
    expect(screen.getByText("Ilemela, Mwanza")).toBeTruthy();
  });

  it("answers connection requests inline", async () => {
    const connections = fakeConnections({
      received: vi.fn().mockResolvedValue([
        {
          requestId: "q1",
          memberId: "m2",
          fullName: "Asking Person",
          headline: "Teacher",
          photoUrl: null,
          note: "We met on Sunday",
        },
      ]),
    });
    await show(fakeApi(), connections);
    expect(screen.getByText("We met on Sunday")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Accept" })));
    expect(connections.answer).toHaveBeenCalledWith("q1", true);
  });

  it("previews the five newest requests and shows the full count", async () => {
    const received = Array.from({ length: 10 }, (_, index) => ({
      requestId: `request-${index}`,
      memberId: `member-${index}`,
      fullName: `Member ${index}`,
      headline: "",
      photoUrl: null,
      note: `Request note ${index}`,
    }));
    await show(fakeApi(), fakeConnections({ received: vi.fn().mockResolvedValue(received) }));
    expect(screen.getByText("10 waiting for you")).toBeTruthy();
    expect(screen.getAllByText(/^Request note /).map((note) => note.textContent)).toEqual(
      received.slice(0, 5).map((request) => request.note),
    );
  });

  it("gives each widget its own empty state", async () => {
    await show(fakeApi(), fakeConnections());
    expect(screen.getByText("No requests waiting")).toBeTruthy();
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
  });

  it("previews three sent requests under my activity and keeps the full count", async () => {
    await show(
      fakeApi(),
      fakeConnections({
        sent: vi.fn().mockResolvedValue(
          Array.from({ length: 5 }, (_, index) => ({
            requestId: `sent-${index}`,
            memberId: `member-${index}`,
            fullName: `Waiting Person ${index}`,
            headline: "",
            photoUrl: null,
          })),
        ),
      }),
    );
    expect(screen.getAllByText(/^Waiting Person /)).toHaveLength(3);
    expect(screen.getByText("5")).toBeTruthy();
  });

  it("hides Post an opportunity below Level 3, with the path to upgrade", async () => {
    await show(fakeApi(), fakeConnections());
    expect(screen.getByRole("link", { name: "Browse opportunities" }).getAttribute("href")).toBe(
      "/opportunities",
    );
    expect(screen.getByRole("link", { name: "Share an idea" }).getAttribute("href")).toBe(
      "/ideas/new",
    );
    expect(screen.getByRole("link", { name: "Scan for opportunities" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Post training" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Post an opportunity" })).toBeNull();
    expect(screen.getByText("Verify your business to post opportunities")).toBeTruthy();
  });

  it("asks a Level 2 business to verify further before posting opportunities", async () => {
    await show(fakeApi(welcome({ level: 2 })), fakeConnections());
    expect(screen.queryByRole("link", { name: "Post an opportunity" })).toBeNull();
    expect(screen.getByText("Verify your business to post opportunities")).toBeTruthy();
  });

  it("hides every posting action while posting is paused", async () => {
    await show(fakeApi(welcome({ level: 3, postingPaused: true })), fakeConnections());
    for (const name of ["Share an idea", "Post training", "Post an opportunity"])
      expect(screen.queryByRole("link", { name })).toBeNull();
    expect(screen.getByRole("link", { name: "Scan for opportunities" })).toBeTruthy();
    expect(
      screen.getByText("Your posting is paused until an Administrator lifts it."),
    ).toBeTruthy();
  });

  it("offers Post an opportunity to a Level 3 poster", async () => {
    await show(fakeApi(welcome({ level: 3 })), fakeConnections());
    expect(screen.getByRole("link", { name: "Post an opportunity" }).getAttribute("href")).toBe(
      "/opportunities/new",
    );
    expect(screen.queryByText("Verify your business to post opportunities")).toBeNull();
  });

  it("shows no community counts at all", async () => {
    await show(fakeApi(), fakeConnections());
    expect(
      screen.queryByText(/verified members|registered businesses|ideas in the pool/i),
    ).toBeNull();
  });
});

describe("My activity: training and events (T01)", () => {
  it("lists upcoming training and events, with a waitlist spot", async () => {
    await show(
      fakeApi(welcome(), [
        {
          kind: "training",
          id: "t1",
          title: "Bookkeeping basics",
          startsAt: null,
          status: "registered",
          waitlistPosition: null,
        },
        {
          kind: "event",
          id: "e1",
          title: "Business breakfast",
          startsAt: "2099-11-10T05:30:00Z",
          status: "waitlisted",
          waitlistPosition: 2,
        },
      ]),
      fakeConnections(),
    );
    expect(screen.getByRole("link", { name: "Bookkeeping basics" }).getAttribute("href")).toBe(
      "/training/t1",
    );
    expect(screen.getByText(/^Training · Self-paced · You have a seat\.$/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Business breakfast" }).getAttribute("href")).toBe(
      "/events/e1",
    );
    expect(screen.getByText(/You are number 2 on the waitlist\.$/)).toBeTruthy();
    expect(screen.queryByText("Nothing here yet")).toBeNull();
  });
});

describe("Home layout (13 Nov 2026 redesign)", () => {
  const showWith = (width: number) => {
    setWidth(width);
    return act(async () => {
      render(
        <DashboardScreen
          api={fakeApi()}
          connections={fakeConnections()}
          today={new Date(2026, 10, 4, 19)}
        />,
      );
    });
  };

  it("opens with the canvas welcome, the member's badges and what they can do (canvas, U01)", async () => {
    await showWith(COMPUTER);
    expect(screen.getByRole("heading", { name: "Good evening, Dash" })).toBeTruthy();
    expect(screen.getByText("Verified member")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Your profile" })).toBeNull();
    for (const name of ["Share an idea", "Post training"])
      expect(screen.getByRole("link", { name })).toBeTruthy();
  });

  it("shows the empty state when there are no pending requests", async () => {
    await showWith(COMPUTER);
    expect(screen.getByText("No requests waiting")).toBeTruthy();
    expect(screen.queryByText("Find people to connect with.")).toBeNull();
    expect(screen.queryByRole("link", { name: "Find people" })).toBeNull();
  });

  it("keeps the same pieces on a phone, stacked", async () => {
    await showWith(PHONE);
    expect(screen.queryByRole("link", { name: "Complete your profile" })).toBeNull();
    expect(screen.getByText("No requests waiting")).toBeTruthy();
  });
});

describe("Home on the combined canvas (U01)", () => {
  const scan = {
    matches: vi.fn().mockResolvedValue([
      {
        id: "j1",
        type: "job",
        title: "Accountant",
        closingAt: "2026-11-20",
        reasons: [
          { code: "skills", skills: ["tax"] },
          { code: "location", kind: "remote" },
        ],
      },
      { id: "t1", type: "tender", title: "School uniforms", closingAt: "2026-12-02", reasons: [] },
    ]),
    missing: vi.fn().mockResolvedValue([]),
  } as never;
  const widgets = {
    latest: vi.fn().mockResolvedValue([]),
    featured: vi.fn().mockResolvedValue([
      {
        id: "f1",
        type: "job",
        title: "Featured post",
        sector: { en: "Finance", sw: "Fedha" },
        posterName: "Poster",
        closingAt: "2026-11-30",
      },
    ]),
  };

  async function showHome(w: Welcome, width = COMPUTER) {
    setWidth(width);
    await act(async () => {
      render(
        <DashboardScreen
          api={fakeApi(w)}
          connections={fakeConnections()}
          scan={scan}
          widgets={widgets}
          today={new Date("2026-11-04T09:00:00+03:00")}
        />,
      );
    });
  }

  it("loads six latest items on desktop and three on mobile", async () => {
    await showHome(welcome());
    expect(widgets.latest).toHaveBeenLastCalledWith("all", 6);
    cleanup();
    await showHome(welcome(), PHONE);
    expect(widgets.latest).toHaveBeenLastCalledWith("all", 3);
  });

  it("keeps categories and puts business verification above discovery without profile cards", async () => {
    await showHome(
      welcome({
        categories: ["professional", "businessperson"],
        businessName: "Dash Tailoring",
        level: 1,
      }),
    );
    expect(screen.getAllByText("Professional").length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { name: "My profiles" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your profile" })).toBeNull();
    const discovery = screen.getByRole("heading", { name: "Latest opportunities and more" });
    for (const name of ["Share an idea", "Post training", "Verify your business"]) {
      const action = screen.getByRole("link", { name });
      expect(
        action.compareDocumentPosition(discovery) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(screen.queryByRole("link", { name: "Add certificates" })).toBeNull();
  });

  it("lists jobs for the member's skills with the reasons, and tenders only for a businessperson", async () => {
    await showHome(welcome({ categories: ["professional"] }), PHONE);
    expect(screen.getByRole("heading", { name: "Jobs for your skills" })).toBeTruthy();
    expect(screen.getByText("Job · Accountant")).toBeTruthy();
    expect(screen.getByText("Remote work")).toBeTruthy();
    expect(screen.queryByText(/Your skills: tax/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Tenders for your business" })).toBeNull();
    cleanup();
    await showHome(welcome({ categories: ["businessperson"] }));
    expect(screen.getByRole("heading", { name: "Tenders for your business" })).toBeTruthy();
    expect(screen.getByText("Tender · School uniforms")).toBeTruthy();
  });

  it("shows featured opportunities in their own section", async () => {
    await showHome(welcome());
    expect(screen.getByRole("heading", { name: "Featured opportunities" })).toBeTruthy();
    expect(screen.getByText("Featured post")).toBeTruthy();
  });
});
