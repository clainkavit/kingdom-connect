import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearMemberCache, signedInAs, useCachedLoad } from "./cache";

afterEach(() => {
  cleanup();
  clearMemberCache();
});

function Show({
  load,
  attempt = 0,
  forSession = false,
}: {
  load: () => Promise<string>;
  attempt?: number;
  forSession?: boolean;
}) {
  const loaded = useCachedLoad(["thing"], load, attempt, { forSession });
  return <p>{loaded.state === "ready" ? loaded.value : loaded.state}</p>;
}

const settle = () => act(async () => undefined);

describe("useCachedLoad (U07)", () => {
  it("shows loading the first time, then the data", async () => {
    render(<Show load={() => Promise.resolve("first")} />);
    expect(screen.getByText("loading")).toBeTruthy();
    await settle();
    expect(screen.getByText("first")).toBeTruthy();
  });

  it("shows the cached data at once on a second open and refreshes it quietly", async () => {
    const view = render(<Show load={() => Promise.resolve("first")} />);
    await settle();
    view.unmount();

    let finish: (value: string) => void = () => undefined;
    const fresh = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    render(<Show load={fresh} />);
    expect(screen.getByText("first")).toBeTruthy();
    expect(fresh).toHaveBeenCalledTimes(1);
    await act(async () => finish("fresh"));
    expect(screen.getByText("fresh")).toBeTruthy();
  });

  it("keeps the cached data on screen when a refresh fails", async () => {
    const view = render(<Show load={() => Promise.resolve("first")} />);
    await settle();
    view.unmount();

    render(<Show load={() => Promise.reject(new Error("offline"))} />);
    await settle();
    expect(screen.getByText("first")).toBeTruthy();
  });

  it("says it failed when there is nothing cached", async () => {
    render(<Show load={() => Promise.reject(new Error("offline"))} />);
    await settle();
    expect(screen.getByText("failed")).toBeTruthy();
  });

  it("fetches again when the attempt changes, after a retry or an action", async () => {
    const load = vi.fn().mockResolvedValueOnce("before").mockResolvedValueOnce("after");
    function Retry() {
      const [attempt, setAttempt] = useState(0);
      return (
        <>
          <Show load={load} attempt={attempt} />
          <button onClick={() => setAttempt((a) => a + 1)}>again</button>
        </>
      );
    }
    render(<Retry />);
    await settle();
    expect(screen.getByText("before")).toBeTruthy();
    await act(async () => screen.getByText("again").click());
    expect(screen.getByText("after")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("fetches again each time the attempt changes, even back to an earlier value", async () => {
    const load = vi.fn().mockResolvedValue("x");
    const view = render(<Show load={load} attempt={0} />);
    await settle();
    view.rerender(<Show load={load} attempt={1} />);
    await settle();
    view.rerender(<Show load={load} attempt={0} />);
    await settle();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("asks the server once per session for a list that never changes", async () => {
    const load = vi.fn().mockResolvedValue("regions");
    const view = render(<Show load={load} forSession />);
    await settle();
    view.unmount();
    render(<Show load={load} forSession />);
    await settle();
    expect(screen.getByText("regions")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("forgets everything when the member signs out", async () => {
    const view = render(<Show load={() => Promise.resolve("private")} />);
    await settle();
    view.unmount();
    clearMemberCache();
    render(<Show load={() => new Promise<string>(() => undefined)} />);
    expect(screen.getByText("loading")).toBeTruthy();
    expect(screen.queryByText("private")).toBeNull();
  });
});

describe("signedInAs (U07)", () => {
  it("empties the cache for a different member or a sign-out, not for the same member again", async () => {
    signedInAs("m1");
    const view = render(<Show load={() => Promise.resolve("m1 data")} />);
    await settle();
    view.unmount();

    signedInAs("m1");
    const again = render(<Show load={() => new Promise<string>(() => undefined)} />);
    expect(screen.getByText("m1 data")).toBeTruthy();
    again.unmount();

    signedInAs("m2");
    render(<Show load={() => new Promise<string>(() => undefined)} />);
    expect(screen.getByText("loading")).toBeTruthy();
  });

  it("empties the cache on sign-out", async () => {
    signedInAs("m1");
    const view = render(<Show load={() => Promise.resolve("m1 data")} />);
    await settle();
    view.unmount();
    signedInAs(null);
    render(<Show load={() => new Promise<string>(() => undefined)} />);
    expect(screen.getByText("loading")).toBeTruthy();
  });
});
