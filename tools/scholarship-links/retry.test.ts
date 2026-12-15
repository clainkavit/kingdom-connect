import { describe, expect, it } from "vitest";
import { withRetries } from "./retry";

const noSleep = async () => {};

describe("withRetries (O26)", () => {
  it("gives the first try's result without waiting", async () => {
    const waited: number[] = [];
    const result = await withRetries(async () => "ok", {
      waitsMs: [10, 20],
      sleep: async (ms) => void waited.push(ms),
    });
    expect(result).toBe("ok");
    expect(waited).toEqual([]);
  });

  it("tries again after a timeout and keeps the later result", async () => {
    const waited: number[] = [];
    const retried: number[] = [];
    let calls = 0;
    const result = await withRetries(
      async (attempt) => {
        calls++;
        if (attempt < 3) throw new Error("page.goto: Timeout 30000ms exceeded.");
        return attempt;
      },
      {
        waitsMs: [30_000, 60_000],
        onRetry: (_error, attempt) => retried.push(attempt),
        sleep: async (ms) => void waited.push(ms),
      },
    );
    expect(result).toBe(3);
    expect(calls).toBe(3);
    expect(retried).toEqual([1, 2]);
    expect(waited).toEqual([30_000, 60_000]);
  });

  it("throws the last failure once the waits run out", async () => {
    let calls = 0;
    await expect(
      withRetries(
        async (attempt) => {
          calls++;
          throw new Error(`try ${attempt}`);
        },
        { waitsMs: [1, 1], sleep: noSleep },
      ),
    ).rejects.toThrow("try 3");
    expect(calls).toBe(3);
  });
});
