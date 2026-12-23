/** O26: distinguish a confirmed upstream outage from a collector failure. */
export type Source = "moe" | "daad";
export type Link = { url: string; title: string; closing_hint?: string };

export class KnownSourceUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnownSourceUnavailable";
  }
}

/**
 * On 17 Dec 2026 DAAD took its systems offline following a cyberattack. The
 * scholarship database now redirects to DAAD's official interim notice.
 * Recognize only that successful, HTTPS redirect, not arbitrary empty pages,
 * other hosts, HTTP errors or unknown failures.
 * https://www.daad-interim.de/en/
 */
export function confirmedDaadOutage(
  source: Source,
  finalUrl: string,
  status: number,
): KnownSourceUnavailable | undefined {
  if (source !== "daad" || status < 200 || status >= 300) return;
  const url = new URL(finalUrl);
  if (url.origin !== "https://www.daad-interim.de" && url.origin !== "https://daad-interim.de")
    return;
  if (!["/", "/en/", "/en", "/de/", "/de"].includes(url.pathname)) return;
  return new KnownSourceUnavailable(
    "DAAD scholarship database is temporarily offline following the December 17 cyberattack; original site redirects to https://www.daad-interim.de/en/. Existing links retained; collection will be retried on the next scheduled run.",
  );
}

type Send = (
  body: { source: Source; links: Link[] } | { source: Source; error: string },
) => Promise<string>;

/** A confirmed outage is handled, not a successful import: staff still see the error. */
export async function runSource(
  source: Source,
  read: () => Promise<Link[]>,
  send: Send,
): Promise<"collected" | "unavailable"> {
  try {
    const links = await read();
    console.log(`${source}: ${links.length} links -> ${await send({ source, links })}`);
    return "collected";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      await send({ source, error: message });
    } catch (reportError) {
      console.error(`${source}: report failed: ${reportError}`);
      throw reportError;
    }
    if (source === "daad" && error instanceof KnownSourceUnavailable) {
      console.warn(`::warning title=DAAD source unavailable::${message}`);
      return "unavailable";
    }
    console.error(`${source}: ${message}`);
    throw error;
  }
}
