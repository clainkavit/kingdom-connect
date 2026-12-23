import { describe, expect, it, vi } from "vitest";
import type { Page } from "@playwright/test";
import { openList } from "./collect";
import { confirmedDaadOutage, runSource } from "./source-state";
import { withRetries } from "./retry";

const notice = "https://www.daad-interim.de/en/";
const link = { url: "https://www2.daad.de/?detail=123", title: "Example scholarship" };

describe("DAAD confirmed outage (O26)", () => {
  it("detects only the official interim notice after a successful redirect", () => {
    expect(confirmedDaadOutage("daad", notice, 200)?.message).toContain("temporarily offline");
    expect(confirmedDaadOutage("daad", "https://www2.daad.de/?page=1", 200)).toBeUndefined();
    expect(
      confirmedDaadOutage("daad", "https://www.daad-interim.de.example/en/", 200),
    ).toBeUndefined();
    expect(confirmedDaadOutage("daad", notice, 503)).toBeUndefined();
    expect(confirmedDaadOutage("moe", notice, 200)).toBeUndefined();
  });

  it("reports the known outage once and never submits an empty or partial snapshot", async () => {
    const send = vi.fn(async () => "ok");
    const read = vi.fn(async () => {
      throw confirmedDaadOutage("daad", notice, 200);
    });
    const result = await runSource("daad", read, send);
    expect(result).toBe("unavailable");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      source: "daad",
      error: expect.stringContaining("temporarily offline"),
    });
  });

  it("does not retry the official outage even when retries are otherwise available", async () => {
    const error = confirmedDaadOutage("daad", notice, 200);
    const sleep = vi.fn(async () => {});
    await expect(
      withRetries(
        async () => {
          throw error;
        },
        {
          waitsMs: [30_000, 60_000],
          sleep,
          shouldRetry: (e) => e !== error,
        },
      ),
    ).rejects.toBe(error);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("recognizes the real navigation redirect before waiting for links, including later pages", async () => {
    const goto = vi.fn(async () => ({ url: () => notice, status: () => 200, ok: () => true }));
    const waitForSelector = vi.fn();
    const page = { goto, waitForSelector } as unknown as Page;
    for (const first of [true, false]) {
      await expect(
        openList(page, "daad", "https://www2.daad.de/?page=1", 'a[href*="detail="]', first),
      ).rejects.toThrow("temporarily offline");
    }
    expect(goto).toHaveBeenCalledTimes(2);
    expect(waitForSelector).not.toHaveBeenCalled();
  });

  it("preserves the other source and resumes ordinary collection when DAAD returns", async () => {
    const send = vi.fn(async () => "ok");
    await expect(runSource("moe", async () => [link], send)).resolves.toBe("collected");
    await expect(
      runSource(
        "daad",
        async () => {
          throw confirmedDaadOutage("daad", notice, 200);
        },
        send,
      ),
    ).resolves.toBe("unavailable");
    await expect(runSource("daad", async () => [link], send)).resolves.toBe("collected");
    expect(send.mock.calls).toEqual([
      [{ source: "moe", links: [link] }],
      [{ source: "daad", error: expect.stringContaining("temporarily offline") }],
      [{ source: "daad", links: [link] }],
    ]);
  });

  it("does not hide unknown errors or an outage report that could not be stored", async () => {
    const send = vi.fn(async () => "ok");
    const error = new Error("selector timeout");
    await expect(
      runSource(
        "daad",
        async () => {
          throw error;
        },
        send,
      ),
    ).rejects.toBe(error);
    expect(send).toHaveBeenCalledWith({ source: "daad", error: "selector timeout" });
    const dbError = new Error("receiver failed");
    await expect(
      runSource(
        "daad",
        async () => {
          throw confirmedDaadOutage("daad", notice, 200);
        },
        async () => {
          throw dbError;
        },
      ),
    ).rejects.toBe(dbError);
  });
});
