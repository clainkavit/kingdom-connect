import { chromium, type Page } from "@playwright/test";
import { daadId, moeDeadline } from "./parse";

/**
 * O26: run daily by .github/workflows/scholarship-links.yml. Opens the Ministry of Education and DAAD scholarship
 * lists in a headless browser, because both draw their lists with JavaScript, and sends the notice links to the
 * receive-scholarship-links function. A list it cannot read is reported, so staff see the source as failed.
 *
 * Needs SCHOLARSHIP_LINKS_URL (the function's address) and SCHOLARSHIP_LINKS_KEY (the shared key).
 */

type Link = { url: string; title: string; closing_hint?: string };

const MOE_LIST = "https://www.moe.go.tz/sw/scholarships";
const DAAD_LIST =
  "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=213&subjectGrps=&daad=&intention=&q=&back=1";
const MAX_PAGES = 10;

async function moeLinks(page: Page): Promise<Link[]> {
  const found = new Map<string, Link>();
  for (let n = 1; n <= MAX_PAGES; n++) {
    await page.goto(n === 1 ? MOE_LIST : `${MOE_LIST}?page=${n}`, {
      waitUntil: "networkidle",
      timeout: 90_000,
    });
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
    await page.goto(`${DAAD_LIST}&page=${n}`, { waitUntil: "networkidle", timeout: 90_000 });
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
  });
  const answer = await res.text();
  if (!res.ok) throw new Error(`receive-scholarship-links answered ${res.status}: ${answer}`);
  return answer;
}

async function main() {
  if (!process.env.SCHOLARSHIP_LINKS_URL || !process.env.SCHOLARSHIP_LINKS_KEY)
    throw new Error("Set SCHOLARSHIP_LINKS_URL and SCHOLARSHIP_LINKS_KEY");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let failed = false;
  for (const [source, read] of [
    ["moe", moeLinks],
    ["daad", daadLinks],
  ] as const) {
    try {
      const links = await read(page);
      console.log(`${source}: ${links.length} links -> ${await send({ source, links })}`);
    } catch (error) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`${source}: ${message}`);
      await send({ source, error: message }).catch((e) =>
        console.error(`${source}: report failed: ${e}`),
      );
    }
  }
  await browser.close();
  if (failed) process.exit(1);
}

main();
