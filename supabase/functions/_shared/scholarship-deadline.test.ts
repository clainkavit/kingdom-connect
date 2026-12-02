import { describe, expect, it } from "vitest";
import { beforeDeadline } from "./scholarship-links.ts";

describe("beforeDeadline (scholarship checks on hosted)", () => {
  it("gives the check's answer when it comes in time", async () => {
    await expect(beforeDeadline(Promise.resolve("listed"), 1_000)).resolves.toBe("listed");
  });

  it("gives up on a check still running at the deadline", async () => {
    const slow = new Promise<string>((done) => setTimeout(() => done("listed"), 200));
    await expect(beforeDeadline(slow, 20)).rejects.toThrow("The check took too long");
  });

  it("passes a check's own failure through", async () => {
    await expect(
      beforeDeadline(Promise.reject(new Error("Gemini answered 500")), 1_000),
    ).rejects.toThrow("Gemini answered 500");
  });
});
