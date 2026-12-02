import { daadDetailUrl, moeAssetId } from "./scholarships.ts";

/** O26: notice links the GitHub Actions collector reads from lists that need JavaScript (Ministry of Education, DAAD). */

export type CollectedLink = { url: string; title: string; closing_hint?: string };

const HOSTS: Record<string, readonly string[]> = {
  moe: ["www.moe.go.tz", "cms.moe.go.tz"],
  daad: ["www2.daad.de"],
};

export const COLLECTOR_SOURCES = Object.keys(HOSTS);
const MAX_LINKS = 300;

/** Constant-time comparison with the shared key; a missing or short key never matches. */
export function checkCollectorKey(given: string, expected: string | undefined): boolean {
  if (!expected || expected.length < 16 || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

/** The source's own https notice links, each once, at most 300. Anything else is dropped. */
export function cleanLinks(source: string, items: unknown[]): CollectedLink[] {
  const hosts = HOSTS[source];
  if (!hosts) throw new Error(`unknown source ${source}`);
  const kept = new Map<string, CollectedLink>();
  for (const item of items) {
    const raw = item as Record<string, unknown>;
    const url = text(raw?.url, 1000);
    const title = text(raw?.title, 300);
    if (!url || !title || kept.has(url)) continue;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:" || !hosts.includes(parsed.host)) continue;
    const closing_hint = text(raw.closing_hint, 80);
    kept.set(url, closing_hint ? { url, title, closing_hint } : { url, title });
    if (kept.size >= MAX_LINKS) break;
  }
  return [...kept.values()];
}

/** Each link with the id its listing is named by; DAAD links become one address per scholarship. */
export function keyed(source: string, links: CollectedLink[]): (CollectedLink & { key: string })[] {
  return links.flatMap((link) => {
    if (source === "moe") {
      const key = moeAssetId(link.url);
      return key ? [{ ...link, key }] : [];
    }
    const url = daadDetailUrl(link.url);
    const key = url ? new URL(url).searchParams.get("detail") : null;
    return url && key ? [{ ...link, url, key }] : [];
  });
}

/** The check's answer, or a failure once `ms` have passed, so a run ends before the function is stopped. */
export async function beforeDeadline<T>(check: Promise<T>, ms: number): Promise<T> {
  check.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error("The check took too long")), Math.max(ms, 0));
  });
  try {
    return await Promise.race([check, late]);
  } finally {
    clearTimeout(timer);
  }
}
