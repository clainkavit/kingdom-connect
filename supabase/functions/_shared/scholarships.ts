import { geminiText, type Listing } from "./public-listings.ts";

/** Scholarships and fellowships (OPP-10, #389): the readers' shared check of whether Tanzanians can apply. */

export const CSCUK_LIST = "https://cscuk.fcdo.gov.uk/about-us/scholarships-and-fellowships/";
const CSCUK_PROGRAMME = /^https:\/\/cscuk\.fcdo\.gov\.uk\/scholarships\/([a-z0-9-]+)\/?$/;

/** The same names as `public.fields_of_study`; a test compares them with the migration. */
export const FIELDS_OF_STUDY = [
  "Any field",
  "Agriculture and food",
  "Arts and humanities",
  "Business and economics",
  "Computing and IT",
  "Education",
  "Engineering and technology",
  "Environment and natural resources",
  "Health and medicine",
  "Law",
  "Mathematics and statistics",
  "Natural sciences",
  "Social sciences",
  "Public policy and development",
] as const;

const LEVELS = ["undergraduate", "masters", "phd", "short_programme", "non_degree"] as const;
const PLACES = ["abroad", "online", "tanzania"] as const;
const ELIGIBILITY = ["yes", "no", "unclear"] as const;

const MAX_NOTICE_CHARS = 20_000;

export type Notice = {
  url: string;
  slug: string;
  title: string;
  text: string;
  /** The eligible countries the page itself lists, lower case, or null when it lists none. */
  countries: string[] | null;
  /** The announcement PDF a page points to, which the reader hands to the AI (DAAD). */
  announcement?: string;
  provider?: string;
  language?: "en" | "sw";
};

export type Checked = {
  eligibility: (typeof ELIGIBILITY)[number];
  provider?: string;
  quote?: string;
  who_can_apply?: string;
  level?: (typeof LEVELS)[number];
  field_of_study?: (typeof FIELDS_OF_STUDY)[number];
  place?: (typeof PLACES)[number];
  country?: string;
  pays?: string;
  closing_date?: string;
  rolling: boolean;
  summary?: string;
};

/** Named entities the source pages use; numeric ones are decoded from their number. Case matters (Ouml, ouml). */
const ENTITIES: Record<string, string> = {
  amp: "&",
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  bdquo: "„",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  bull: "•",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  eacute: "é",
  egrave: "è",
  aacute: "á",
  agrave: "à",
  ccedil: "ç",
  ocirc: "ô",
};

function entity(whole: string, name: string): string {
  if (name.startsWith("#x") || name.startsWith("#X"))
    return String.fromCodePoint(parseInt(name.slice(2), 16));
  if (name.startsWith("#")) return String.fromCodePoint(Number(name.slice(1)));
  return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? whole;
}

/** Plain text from HTML: scripts and styles dropped, tags removed, entities decoded. */
export function htmlText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, entity)
    .replace(/\s+/g, " ")
    .trim();
}

export function readCscukLinks(html: string): string[] {
  const links = [...html.matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1]!)
    .filter((url) => CSCUK_PROGRAMME.test(url))
    .filter((url) => !/host-organisations|university-applications/.test(url));
  return [...new Set(links)];
}

export function readCscukNotice(html: string, url: string): Notice {
  const article = html.match(/<article[^>]*class="([^"]*)"/);
  const title = html.match(/<h1 class="entry-title"[^>]*>([\s\S]*?)<\/h1>/);
  const start = html.indexOf('<div class="entry-content');
  if (!article || !title || start < 0)
    throw new Error("The Commonwealth page is in an unexpected shape");
  const countries = [...article[1]!.matchAll(/cscukscholarshipcountry-([a-z-]+)/g)].map(
    (m) => m[1]!,
  );
  return {
    url,
    slug: url.match(CSCUK_PROGRAMME)?.[1] ?? url,
    title: htmlText(title[1]!),
    text: htmlText(html.slice(start)).slice(0, MAX_NOTICE_CHARS),
    countries: countries.length ? countries : null,
  };
}

const CHECK_SCHEMA = {
  type: "OBJECT",
  properties: {
    eligibility: { type: "STRING", enum: [...ELIGIBILITY] },
    provider: { type: "STRING", nullable: true },
    quote: { type: "STRING", nullable: true },
    who_can_apply: { type: "STRING", nullable: true },
    level: { type: "STRING", enum: [...LEVELS], nullable: true },
    field_of_study: { type: "STRING", enum: [...FIELDS_OF_STUDY], nullable: true },
    place: { type: "STRING", enum: [...PLACES], nullable: true },
    country: { type: "STRING", nullable: true },
    pays: { type: "STRING", nullable: true },
    closing_date: { type: "STRING", nullable: true },
    rolling: { type: "BOOLEAN" },
    summary: { type: "STRING", nullable: true },
  },
  required: ["eligibility", "rolling"],
};

/** The notice's text, and its PDF when there is one (a Ministry notice is only a PDF; DAAD links one). */
export function geminiScholarshipRequest(notice: Notice, pdfBase64?: string, today?: string) {
  const pdf = pdfBase64 ? [{ inline_data: { mime_type: "application/pdf", data: pdfBase64 } }] : [];
  return {
    contents: [
      {
        parts: [
          ...pdf,
          {
            text:
              `This is the official notice of a scholarship, fellowship or grant: "${notice.title}" (${notice.url}).\n` +
              "1. eligibility: can a citizen of Tanzania, living in Tanzania, apply? Answer yes when the notice names " +
              "Tanzania, or a group Tanzania belongs to (for example Commonwealth countries, Sub-Saharan Africa, " +
              "East Africa, low and middle income countries, developing countries, ODA countries, all nationalities). " +
              "Answer no when it limits applicants to places or groups that leave Tanzania out (for example " +
              "non-ODA countries, or one other country). Answer unclear when the notice does not say, or points to " +
              "eligible countries listed somewhere else.\n" +
              "2. quote: the exact sentence from the notice that your answer rests on.\n" +
              "3. who_can_apply: one line under 300 characters with the level of study, field, age and other " +
              "conditions, as the notice states them.\n" +
              "4. provider: the organisation that gives it. level, field_of_study, place (abroad, online or tanzania), country (where it takes place, if " +
              "abroad), pays (what it funds, as the notice says), summary (one line under 200 characters).\n" +
              (today ? `Today is ${today}. ` : "") +
              "5. closing_date: the next closing date for applications as YYYY-MM-DD, only if it is stated and " +
              "applications are open or about to open; null if applications are closed or no date is given. " +
              "Distinguish application opening, interview and decision dates from actual submission deadlines. " +
              "If the notice gives a deadline that repeats each year (for example 1 March each year), give its " +
              "next date after today. " +
              "rolling: true only if applications are accepted at any time.\n" +
              "Use null for anything the notice does not state. Do not invent details.\n\n" +
              (notice.text ? `Notice:\n${notice.text}` : "The notice is the attached PDF."),
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: CHECK_SCHEMA,
      temperature: 0,
    },
  };
}

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  list.includes(value as T) ? (value as T) : undefined;
const isoDate = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

export function readScholarshipCheck(answer: unknown): Checked {
  const body = geminiText(answer);
  if (!body) throw new Error("Gemini gave no answer for a scholarship notice");
  const read = JSON.parse(body) as Record<string, unknown>;
  const eligibility = oneOf(ELIGIBILITY, read.eligibility);
  if (!eligibility) throw new Error("Gemini answered a scholarship notice in an unexpected shape");
  return {
    eligibility,
    provider: text(read.provider, 120),
    quote: text(read.quote, 500),
    who_can_apply: text(read.who_can_apply, 500),
    level: oneOf(LEVELS, read.level),
    field_of_study: oneOf(FIELDS_OF_STUDY, read.field_of_study),
    place: oneOf(PLACES, read.place),
    country: text(read.country, 80),
    pays: text(read.pays, 200),
    closing_date: isoDate(read.closing_date),
    rolling: read.rolling === true,
    summary: text(read.summary, 500),
  };
}

const PROVIDERS: Record<string, string> = {
  "cscuk.fcdo.gov.uk": "Commonwealth Scholarship Commission",
};

export const DAAD_SEARCH =
  "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/";
/** DAAD's code for Tanzania as the country of origin in its search. */
export const DAAD_TANZANIA = "213";

/** One address per DAAD scholarship, asked with Tanzania as the country of origin. */
export function daadDetailUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const detail = url.searchParams.get("detail");
  if (url.host !== "www2.daad.de" || !detail || !/^\d+$/.test(detail)) return null;
  return `${DAAD_SEARCH}?status=&origin=${DAAD_TANZANIA}&detail=${detail}`;
}

export function readDaadNotice(html: string, url: string): Notice {
  const title = html.match(/<h2 class="title">([\s\S]*?)<\/h2>/);
  if (!title) throw new Error("The DAAD page is in an unexpected shape");
  const start = html.search(/submit an application/i);
  const end = html.search(/is the country in which you are living/i);
  const list = start >= 0 && end > start ? html.slice(start, end) : "";
  const countries = [...list.matchAll(/<option[^>]*>([^<]+)<\/option>/g)]
    .map((m) => htmlText(m[1]!).toLowerCase().split(",")[0]!.trim())
    .filter(Boolean);
  const announcement = html.match(
    /<a href="(https:\/\/[^"]+\.pdf)"[^>]*>\s*Current Announcement\s*<\/a>/i,
  );
  const body = html.slice(html.indexOf(title[0]) + title[0].length, start >= 0 ? start : undefined);
  return {
    url,
    slug: new URL(url).searchParams.get("detail") ?? url,
    title: htmlText(title[1]!.replace(/<strong>[\s\S]*?<\/strong>/g, "")),
    text: htmlText(body).slice(0, MAX_NOTICE_CHARS),
    countries: countries.length ? countries : null,
    announcement: announcement?.[1],
  };
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** The Ministry list's "Mwisho wa maombi" text, such as "February 15, 2027 at 8:00 AM", as a date; "-" is none. */
export function moeClosingHint(hint: string | undefined): string | null {
  const m = hint?.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  const month = m ? MONTHS.indexOf(m[1]!.toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const date = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
  return validCalendarDate(date) ?? null;
}

/** The Ministry's file id in a download link, which names the notice. */
export function moeAssetId(url: string): string | null {
  return decodeURIComponent(url).match(/media-assets\/([A-Z0-9]{20,})/)?.[1] ?? null;
}

const SWAHILI = /\b(UFADHILI|MASOMO|SERIKALI|MAJINA|WANAFUNZI|KWA|NA|YA|WA)\b/i;

export function moeLanguage(title: string): "en" | "sw" {
  return SWAHILI.test(title) ? "sw" : "en";
}

/**
 * A listing to save, "filtered" when Tanzanians cannot apply, or "not_open" when there is no open closing date
 * (nothing is listed before its dates are announced). A country list on the page itself decides over the AI.
 */
export function scholarshipListing(
  notice: Notice,
  checked: Checked,
  today: string,
): Listing | "filtered" | "not_open" {
  let eligibility: "yes" | "unclear";
  let quote = checked.quote;
  if (notice.countries) {
    if (!notice.countries.includes("tanzania")) return "filtered";
    eligibility = "yes";
    quote = "Tanzania is on the eligible country list of the official page.";
  } else if (checked.eligibility === "no") {
    return "filtered";
  } else {
    eligibility = checked.eligibility;
  }
  if (!checked.rolling && (!checked.closing_date || checked.closing_date < today))
    return "not_open";
  return {
    external_id: `${notice.slug}:${checked.rolling ? "rolling" : checked.closing_date}`,
    title: notice.title.slice(0, 300),
    employer: notice.provider ?? checked.provider ?? PROVIDERS[new URL(notice.url).host],
    summary: checked.summary,
    details: {},
    original_url: notice.url,
    language: notice.language ?? "en",
    closing_on: checked.rolling ? undefined : checked.closing_date,
    eligibility,
    eligibility_quote: quote,
    who_can_apply: checked.who_can_apply,
    level: checked.level,
    field_of_study: checked.field_of_study,
    place: checked.place,
    country: checked.place === "abroad" ? checked.country : undefined,
    pays: checked.pays,
    rolling: checked.rolling,
  };
}

/** The card is a hint, not an authoritative deadline. Keep a real discrepancy in the staff queue
 * with no default closing date so staff must consult the notice and explicitly enter a date.
 * A missing card hint still excludes non-call PDFs (e.g. lists of successful applicants).
 * Keep the card-derived external id used by O26, including for a conflict, to avoid duplicates.
 */
function validCalendarDate(date: string | undefined): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date
    ? undefined
    : date;
}

export function moeScholarshipListing(
  notice: Notice,
  checked: Checked,
  listed: string,
  today: string,
): Listing | "filtered" | "not_open" {
  const cardDate = validCalendarDate(listed);
  if (!cardDate) return "not_open";
  const noticeDate = validCalendarDate(checked.closing_date);
  const futureCard = cardDate >= today;
  const futureNotice = noticeDate !== undefined && noticeDate >= today;
  if (!futureCard && !futureNotice && !checked.rolling) return "not_open";

  if (noticeDate === cardDate && !checked.rolling)
    return scholarshipListing(notice, { ...checked, closing_date: cardDate }, today);

  // Neither an unconfirmed card nor an extracted PDF date can expire the review item.
  // The base helper supplies eligibility and all other scholarship fields; staff resolve the deadline.
  const candidate = futureCard ? cardDate : futureNotice ? noticeDate : today;
  const draft = scholarshipListing(
    notice,
    { ...checked, closing_date: candidate, rolling: false },
    today,
  );
  if (typeof draft === "string") return draft;
  return {
    ...draft,
    external_id: `${notice.slug}:${cardDate}`,
    closing_on: undefined,
    details: {
      ...draft.details,
      deadline_review: {
        card_date: cardDate,
        notice_date: noticeDate ?? null,
        notice_rolling: checked.rolling,
      },
    },
  };
}
