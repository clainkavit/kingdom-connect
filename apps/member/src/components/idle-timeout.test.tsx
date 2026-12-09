import "../test-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Text } from "react-native";
import { IdleTimeout, type IdleDeps } from "./idle-timeout";

const minute = 60_000;
const hour = 60 * minute;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fakeDeps(stored: string | null = null): IdleDeps & { signOut: ReturnType<typeof vi.fn> } {
  let saved = stored;
  return {
    read: async () => saved,
    write: async (value) => {
      saved = value;
    },
    touch: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    now: () => Date.now(),
  };
}

async function show(deps: IdleDeps) {
  await act(async () => {
    render(
      <IdleTimeout account="member" session="s1" deps={deps}>
        <Text>Home</Text>
      </IdleTimeout>,
    );
  });
}

const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

describe("IdleTimeout (R35)", () => {
  it("warns a minute before 24 hours with nothing happening, then signs the member out", async () => {
    const deps = fakeDeps();
    await show(deps);
    expect(screen.getByText("Home")).toBeTruthy();
    await wait(24 * hour - minute);
    expect(screen.getByText("You will be signed out in 1 minute")).toBeTruthy();
    await wait(minute);
    expect(deps.signOut).toHaveBeenCalledTimes(1);
  });

  it("keeps the member signed in when they press Stay signed in", async () => {
    const deps = fakeDeps();
    await show(deps);
    await wait(24 * hour - minute);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stay signed in" })));
    await wait(0);
    expect(screen.queryByText("You will be signed out in 1 minute")).toBeNull();
    await wait(2 * minute);
    expect(deps.signOut).not.toHaveBeenCalled();
    expect(deps.touch).toHaveBeenCalled();
  });

  it("signs out before showing anything when the app opens after 24 hours idle", async () => {
    const deps = fakeDeps(JSON.stringify({ session: "s1", at: -25 * hour }));
    await show(deps);
    expect(deps.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Home")).toBeNull();
  });
});
