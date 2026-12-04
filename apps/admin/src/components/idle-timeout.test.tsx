import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IdleTimeout, type IdleDeps } from "./idle-timeout";

const minute = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fakeDeps(stored: string | null = null) {
  let saved = stored;
  return {
    read: async () => saved,
    write: async (value: string) => {
      saved = value;
    },
    touch: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    now: () => Date.now(),
  } satisfies IdleDeps;
}

async function show(deps: IdleDeps) {
  await act(async () => {
    render(
      <IdleTimeout account="staff" session="s1" deps={deps}>
        <p>Verification queue</p>
      </IdleTimeout>,
    );
  });
}

const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

describe("IdleTimeout for staff (R35)", () => {
  it("warns a minute before 30 minutes with nothing happening, then signs out", async () => {
    const deps = fakeDeps();
    await show(deps);
    await wait(29 * minute - 1000);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await wait(1000);
    expect(
      screen.getByRole("alertdialog", { name: "You will be signed out in 1 minute" }),
    ).toBeTruthy();
    await wait(minute);
    expect(deps.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Verification queue")).toBeNull();
  });

  it("keeps staff signed in when they press Stay signed in", async () => {
    const deps = fakeDeps();
    await show(deps);
    await wait(29 * minute);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stay signed in" })));
    await wait(0);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await wait(5 * minute);
    expect(deps.signOut).not.toHaveBeenCalled();
    expect(deps.touch).toHaveBeenCalled();
  });

  it("counts typing on the page as activity", async () => {
    const deps = fakeDeps();
    await show(deps);
    await wait(20 * minute);
    await act(async () => fireEvent.keyDown(document.body, { key: "a" }));
    await wait(20 * minute);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(deps.signOut).not.toHaveBeenCalled();
  });

  it("signs out before showing anything when opened after 30 minutes idle", async () => {
    const deps = fakeDeps(JSON.stringify({ session: "s1", at: -31 * minute }));
    await show(deps);
    expect(deps.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Verification queue")).toBeNull();
  });
});
