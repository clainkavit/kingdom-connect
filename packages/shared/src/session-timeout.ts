/** R35 (#426): who is signed in decides how long nothing may happen before the sign-out. */
export type IdleAccount = "member" | "staff";

export const IDLE_LIMIT_MS: Record<IdleAccount, number> = {
  member: 24 * 60 * 60_000,
  staff: 30 * 60_000,
};

export const IDLE_WARNING_MS = 60_000;

/** How often an app in use tells the server, which refuses to renew a session idle past its limit. */
export const TOUCH_EVERY_MS = 5 * 60_000;

/** Shared by every tab of one app, so activity in one keeps the others signed in. */
export const LAST_ACTIVITY_KEY = "kc:last-activity";

/** Set on an inactivity sign-out, so the log-in page can say why. */
export const SIGNED_OUT_IDLE_KEY = "kc:signed-out-idle";

export type IdleState = "active" | "warn" | "expired";

export function idleState(account: IdleAccount, lastActivity: number, now: number): IdleState {
  const idle = now - lastActivity;
  const limit = IDLE_LIMIT_MS[account];
  if (idle >= limit) return "expired";
  if (idle >= limit - IDLE_WARNING_MS) return "warn";
  return "active";
}

/** Milliseconds until the state next changes: the warning, then the sign-out. */
export function nextIdleCheck(account: IdleAccount, lastActivity: number, now: number): number {
  const limit = IDLE_LIMIT_MS[account];
  const warnAt = lastActivity + limit - IDLE_WARNING_MS;
  const expireAt = lastActivity + limit;
  return Math.max(0, (now < warnAt ? warnAt : expireAt) - now);
}

export function shouldTouch(lastTouch: number | null, now: number): boolean {
  return lastTouch === null || now - lastTouch >= TOUCH_EVERY_MS;
}

/** The last activity is kept with the session it belongs to, so a new sign-in starts afresh. */
export function lastActivityFor(stored: string | null, session: string, now: number): number {
  try {
    const parsed = JSON.parse(stored ?? "") as { session?: unknown; at?: unknown };
    if (parsed.session === session && typeof parsed.at === "number") return parsed.at;
  } catch {
    return now;
  }
  return now;
}

export const activityRecord = (session: string, at: number): string =>
  JSON.stringify({ session, at });

/** Saving the time on every tap and scroll is wasteful; once every 10 seconds is enough. */
const SAVE_EVERY_MS = 10_000;

export type IdleWatchOptions = {
  account: IdleAccount;
  session: string;
  now: () => number;
  read: () => Promise<string | null>;
  write: (stored: string) => Promise<void>;
  touch: () => Promise<unknown>;
  onState: (state: "active" | "warn") => void;
  onExpired: () => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
};

/** One signed-in session's inactivity: the warning, the sign-out, and telling the server. */
export function createIdleWatch(options: IdleWatchOptions) {
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as number));
  let timer: unknown = null;
  let lastSaved = -Infinity;
  let lastTouch: number | null = null;
  let warning = false;
  let ended = false;

  const schedule = (ms: number) => {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => void check(), Math.min(ms, 2_147_000_000));
  };

  const save = async (at: number) => {
    lastSaved = at;
    await options.write(activityRecord(options.session, at));
  };

  async function check(): Promise<void> {
    if (ended) return;
    const now = options.now();
    const last = lastActivityFor(await options.read(), options.session, now);
    const state = idleState(options.account, last, now);
    if (state === "expired") {
      stop();
      ended = true;
      options.onExpired();
      return;
    }
    warning = state === "warn";
    options.onState(state);
    schedule(nextIdleCheck(options.account, last, now));
  }

  function activity(): void {
    if (ended) return;
    const now = options.now();
    if (warning || now - lastSaved >= SAVE_EVERY_MS) {
      void save(now).then(() => (warning ? check() : undefined));
    }
    if (shouldTouch(lastTouch, now)) {
      lastTouch = now;
      void options.touch();
    }
  }

  async function start(): Promise<void> {
    const now = options.now();
    const stored = await options.read();
    if (lastActivityFor(stored, options.session, now) === now) await save(now);
    await check();
  }

  function stop(): void {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }

  return { start, check, activity, stop };
}
