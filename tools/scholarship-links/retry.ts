/** O26: the scholarship lists are on other people's servers, which are sometimes slow or out of reach for a while. */

export type RetryOptions = {
  /** How long to wait before each try after the first, so its length is the number of extra tries. */
  waitsMs: number[];
  /** Told about each failed try that will be tried again. */
  onRetry?: (error: unknown, attempt: number, waitMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
  /** Return false for a confirmed condition where waiting cannot help. */
  shouldRetry?: (error: unknown) => boolean;
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `task`, trying again after each wait in `waitsMs`; the last failure is thrown. */
export async function withRetries<T>(
  task: (attempt: number) => Promise<T>,
  { waitsMs, onRetry, sleep = pause, shouldRetry = () => true }: RetryOptions,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task(attempt);
    } catch (error) {
      const waitMs = waitsMs[attempt - 1];
      if (waitMs === undefined || !shouldRetry(error)) throw error;
      onRetry?.(error, attempt, waitMs);
      await sleep(waitMs);
    }
  }
}
