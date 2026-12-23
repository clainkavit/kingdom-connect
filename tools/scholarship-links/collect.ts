import { chromium, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { daadId, moeDeadline } from "./parse";
import { withRetries } from "./retry";
import {
  confirmedDaadOutage,
  KnownSourceUnavailable,
  runSource,
  type Link,
  type Source,
} from "./source-state";

/**
 * O26: run daily by .github/workflows/scholarship-links.yml. Opens the Ministry of Education and DAAD scholarship
 * lists in a headless browser, because both draw their lists with JavaScript, and sends the notice links to the
 * receive-scholarship-links function. A list it cannot read is reported, so staff see the source as failed.
 *
 * Needs SCHOLARSHIP_LINKS_URL (the function's address) and SCHOLARSHIP_LINKS_KEY (the shared key).
 */

const MOE_LIST = "https://www.moe.go.tz/sw/scholarships";
const DAAD_LIST =
  "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=213&subjectGrps=&daad=&intention=&q=&back=1";
const MAX_PAGES = 10;
/** How long one try at a page may take to load and show its links. */
const LOAD_TIMEOUT_MS = 45_000;
/** The waits before the second and third tries, for a site that is slow or out of reach for a while. */
const RETRY_WAITS_MS = [30_000, 60_000];
/** How long a later page gets to show links before it counts as past the end of the list. */
const LATER_PAGE_WAIT_MS = 15_000;
/** How long to let the page settle once its links show; a site whose background requests never stop is not waited on. */
const SETTLE_MS = 10_000;

const firstLine = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0];

/**
 * Opens one page of a list and waits for its links. It does not wait for the network to go quiet, which never
 * happened on some days on the DAAD site, and tries again when the site times out. The first page must show links;
 * a later page with none is the end of the list.
 */
export async function openList(
  page: Page,
  source: Source,
  url: string,
  linkSelector: string,
  first: boolean,
) {
  await withRetries(
    async () => {
      // Let the listing links determine readiness; unrelated scripts can delay DOMContentLoaded.
      const response = await page.goto(url, { waitUntil: "commit", timeout: LOAD_TIMEOUT_MS });
      if (response) {
        const outage = confirmedDaadOutage(source, response.url(), response.status());
        if (outage) throw outage;
        if (!response.ok())
          throw new Error(`${source}: HTTP ${response.status()} while opening list`);
      }
      const shown = page.waitForSelector(linkSelector, {
        timeout: first ? LOAD_TIMEOUT_MS : LATER_PAGE_WAIT_MS,
      });
      if (first) await shown;
      else if (!(await shown.catch(() => null))) return;
      await page.waitForLoadState("networkidle", { timeout: SETTLE_MS }).catch(() => undefined);
    },
    {
      waitsMs: RETRY_WAITS_MS,
      shouldRetry: (error) => !(error instanceof KnownSourceUnavailable),
      onRetry: (error, attempt, waitMs) =>
        console.warn(
          `${source}: try ${attempt} failed (${firstLine(error)}), trying again in ${waitMs / 1000}s`,
        ),
    },
  );
}

async function moeLinks(page: Page): Promise<Link[]> {
  const found = new Map<string, Link>();
  for (let n = 1; n <= MAX_PAGES; n++) {
    await openList(
      page,
      "moe",
      n === 1 ? MOE_LIST : `${MOE_LIST}?page=${n}`,
      'a[href*="cms-media"]',
      n === 1,
    );
    const cards = await page.$$eval('a[href*="cms-media"]', (anchors) =>
      anchors.map((a) => {
        let card: Element | null = a;
        while (card && !card.querySelector("h2")) card = card.parentElement;
        return {
          url: (a as HTMLAnchorElement).href,
          title: card?.querySelector("h2")?.textContent?.trim() ?? "",
          text: (card?.textContent ?? "").replace(/\s+/g, " "),
        };
      }),
    );
    const before = found.size;
    for (const c of cards)
      if (c.title && !found.has(c.url))
        found.set(c.url, { url: c.url, title: c.title, closing_hint: moeDeadline(c.text) });
    if (found.size === before) break;
  }
  if (found.size === 0) throw new Error("The Ministry list showed no notices");
  return [...found.values()];
}

async function daadLinks(page: Page): Promise<Link[]> {
  const found = new Map<string, Link>();
  for (let n = 1; n <= MAX_PAGES; n++) {
    await openList(page, "daad", `${DAAD_LIST}&page=${n}`, 'a[href*="detail="]', n === 1);
    const anchors = await page.$$eval('a[href*="detail="]', (as) =>
      as.map((a) => ({ url: (a as HTMLAnchorElement).href, title: (a.textContent ?? "").trim() })),
    );
    const before = found.size;
    for (const a of anchors) {
      const id = daadId(a.url);
      if (id && a.title && !found.has(id))
        found.set(id, { url: a.url, title: a.title.replace(/\s*•\s*DAAD$/, "") });
    }
    if (found.size === before) break;
  }
  if (found.size === 0) throw new Error("The DAAD search showed no scholarships");
  return [...found.values()];
}

async function send(body: Record<string, unknown>) {
  const res = await fetch(process.env.SCHOLARSHIP_LINKS_URL!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-collector-key": process.env.SCHOLARSHIP_LINKS_KEY!,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const answer = await res.text();
  if (!res.ok) throw new Error(`receive-scholarship-links answered ${res.status}: ${answer}`);
  return answer;
}

async function main() {
  if (!process.env.SCHOLARSHIP_LINKS_URL || !process.env.SCHOLARSHIP_LINKS_KEY)
    throw new Error("Set SCHOLARSHIP_LINKS_URL and SCHOLARSHIP_LINKS_KEY");
  const requested = process.argv.slice(2);
  if (
    requested.length > 1 ||
    (requested.length === 1 && requested[0] !== "moe" && requested[0] !== "daad")
  )
    throw new Error("Usage: collect.ts [moe|daad]");
  const browser = await chromium.launch();
  try {
    // Give each source its own context, and don't make DAAD wait for a slow Ministry run.
    const sources = [
      ["moe", moeLinks],
      ["daad", daadLinks],
    ] as const;
    const results = await Promise.allSettled(
      sources
        .filter(([source]) => requested.length === 0 || requested[0] === source)
        .map(async ([source, read]) => {
          await runSource(
            source,
            async () => {
              const page = await browser.newPage();
              try {
                return await read(page);
              } finally {
                await page.context().close();
              }
            },
            send,
          );
        }),
    );
    if (results.some((result) => result.status === "rejected")) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main();
