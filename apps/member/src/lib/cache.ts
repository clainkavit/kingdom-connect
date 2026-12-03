import { focusManager, QueryClient, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

export type Loaded<T> = { state: "loading" } | { state: "failed" } | { state: "ready"; value: T };

/**
 * U07: the member app's data cache. Memory only: nothing is written to the device, and
 * `clearMemberCache` empties it when the member signs out or another member signs in.
 */
export const memberCache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 0, gcTime: 30 * 60_000, refetchOnWindowFocus: true },
  },
});

if (Platform.OS !== "web") {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) =>
      setFocused(state === "active"),
    );
    return () => subscription.remove();
  });
}

let cachedFor: string | null = null;

export function clearMemberCache(): void {
  memberCache.clear();
}

/** Empties the cache when the member signs out or a different member signs in, not on a token refresh. */
export function signedInAs(memberId: string | null): void {
  if (memberId === cachedFor) return;
  cachedFor = memberId;
  clearMemberCache();
}

/** Changes cached data in place, for an action the screen shows before the server answers. */
export function updateCached<T>(key: readonly unknown[], update: (current: T | undefined) => T) {
  memberCache.setQueryData<{ value: T }>(key, (old) => ({ value: update(old?.value) }));
}

/**
 * Like `useLoad`, but a screen opened before shows its last data at once and refreshes it
 * quietly. `forSession` keeps a list that never changes for the whole session. A new
 * `attempt` fetches again, for a retry or after an action changed the data. A query that is
 * not `enabled` waits, showing cached data if there is any.
 */
export function useCachedLoad<T>(
  key: readonly unknown[],
  load: () => Promise<T>,
  attempt = 0,
  options: { forSession?: boolean; enabled?: boolean } = {},
): Loaded<T> {
  const query = useQuery(
    {
      queryKey: key,
      queryFn: async () => ({ value: await load() }),
      staleTime: options.forSession ? Infinity : 0,
      enabled: options.enabled ?? true,
    },
    memberCache,
  );
  const lastAttempt = useRef(attempt);
  useEffect(() => {
    if (attempt === lastAttempt.current) return;
    lastAttempt.current = attempt;
    void query.refetch({ cancelRefetch: false });
  }, [attempt]);

  if (query.data) return { state: "ready", value: query.data.value };
  if (query.isError && !query.isFetching) return { state: "failed" };
  return { state: "loading" };
}
