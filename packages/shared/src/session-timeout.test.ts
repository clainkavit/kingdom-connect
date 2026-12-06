import { describe, expect, it, vi } from "vitest";
import {
  createIdleWatch,
  IDLE_LIMIT_MS,
  lastActivityFor,
  idleState,
  nextIdleCheck,
  shouldTouch,
  TOUCH_EVERY_MS,
} from "./session-timeout";

const minute = 60_000;
const hour = 60 * minute;

describe("idleState (R35)", () => {
  it("keeps a member signed in for 24 hours with nothing happening, warning in the last minute", () => {
    expect(idleState("member", 0, 23 * hour)).toBe("active");
    expect(idleState("member", 0, 24 * hour - minute)).toBe("warn");
    expect(idleState("member", 0, 24 * hour)).toBe("expired");
  });

  it("signs staff out after 30 minutes, warning at 29", () => {
    expect(idleState("staff", 0, 28 * minute)).toBe("active");
    expect(idleState("staff", 0, 29 * minute)).toBe("warn");
    expect(idleState("staff", 0, 30 * minute)).toBe("expired");
  });

  it("counts from the last activity, so an active person is never signed out", () => {
    expect(idleState("staff", 10 * hour, 10 * hour + 5 * minute)).toBe("active");
  });
});

describe("nextIdleCheck (R35)", () => {
  it("waits until the warning, then until the sign-out", () => {
    expect(nextIdleCheck("staff", 0, 0)).toBe(29 * minute);
    expect(nextIdleCheck("staff", 0, 29 * minute)).toBe(minute);
    expect(nextIdleCheck("member", 0, IDLE_LIMIT_MS.member + minute)).toBe(0);
  });
});

describe("shouldTouch (R35)", () => {
  it("tells the server at once, then at most every 5 minutes", () => {
    expect(shouldTouch(null, 0)).toBe(true);
    expect(shouldTouch(0, TOUCH_EVERY_MS - 1)).toBe(false);
    expect(shouldTouch(0, TOUCH_EVERY_MS)).toBe(true);
  });
});

describe("lastActivityFor (R35)", () => {
  it("uses the stored time only for the same session", () => {
    const stored = JSON.stringify({ session: "s1", at: 5 });
    expect(lastActivityFor(stored, "s1", 99)).toBe(5);
    expect(lastActivityFor(stored, "s2", 99)).toBe(99);
    expect(lastActivityFor(null, "s1", 99)).toBe(99);
    expect(lastActivityFor("not json", "s1", 99)).toBe(99);
  });
});

describe("createIdleWatch (R35)", () => {
  function setup(stored: string | null = null) {
    let now = 0;
    let saved = stored;
    const timers: { run: () => void; at: number }[] = [];
    const states: string[] = [];
    const touch = vi.fn().mockResolvedValue("ok");
    const onExpired = vi.fn();
    const watch = createIdleWatch({
      account: "staff",
      session: "s1",
      now: () => now,
      read: async () => saved,
      write: async (value) => {
        saved = value;
      },
      touch,
      onState: (s) => states.push(s),
      onExpired,
      setTimer: (run, ms) => {
        const timer = { run, at: now + ms };
        timers.push(timer);
        return timer;
      },
      clearTimer: (timer) => timers.splice(timers.indexOf(timer as never), 1),
    });
    const advance = async (ms: number) => {
      now += ms;
      for (const timer of timers.filter((t) => t.at <= now)) {
        timers.splice(timers.indexOf(timer), 1);
        timer.run();
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    return { watch, advance, states, touch, onExpired, save: (value: string) => (saved = value) };
  }

  it("warns one minute before the limit and signs out at it", async () => {
    const t = setup();
    await t.watch.start();
    await t.advance(29 * minute);
    expect(t.states.at(-1)).toBe("warn");
    await t.advance(minute);
    expect(t.onExpired).toHaveBeenCalledTimes(1);
  });

  it("starts afresh for a new sign-in, whatever an older session left behind", async () => {
    const t = setup(JSON.stringify({ session: "old", at: -10 * hour }));
    await t.watch.start();
    expect(t.onExpired).not.toHaveBeenCalled();
    expect(t.states.at(-1)).toBe("active");
  });

  it("signs out at once on opening when the same session was idle past the limit", async () => {
    const t = setup(JSON.stringify({ session: "s1", at: -31 * minute }));
    await t.watch.start();
    expect(t.onExpired).toHaveBeenCalledTimes(1);
  });

  it("clears the warning when the person does something, and tells the server", async () => {
    const t = setup();
    await t.watch.start();
    await t.advance(29 * minute);
    t.watch.activity();
    await t.advance(0);
    expect(t.states.at(-1)).toBe("active");
    expect(t.touch).toHaveBeenCalledTimes(1);
    await t.advance(29 * minute);
    expect(t.onExpired).not.toHaveBeenCalled();
  });

  it("follows activity in another tab of the same session", async () => {
    const t = setup();
    await t.watch.start();
    await t.advance(20 * minute);
    t.save(JSON.stringify({ session: "s1", at: 20 * minute }));
    await t.advance(9 * minute);
    expect(t.states.at(-1)).toBe("active");
    expect(t.onExpired).not.toHaveBeenCalled();
    await t.advance(40 * minute);
    expect(t.onExpired).toHaveBeenCalledTimes(1);
  });
});
