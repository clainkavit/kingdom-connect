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
};

export type Checked = {
  eligibility: (typeof ELIGIBILITY)[number];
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

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&nbsp;": " ",
  "&#8217;": "’",
  "&rsquo;": "’",
  "&#8216;": "‘",
  "&lsquo;": "‘",
  "&#8211;": "–",
  "&ndash;": "–",
  "&#8220;": "“",
  "&#8221;": "”",
  "&quot;": '"',
  "&#039;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

/** Plain text from HTML: scripts and styles dropped, tags removed, common entities decoded. */
export function htmlText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[#a-z0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? " ")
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

export function geminiScholarshipRequest(notice: Notice) {
  return {
    contents: [
      {
        parts: [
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
              "4. level, field_of_study, place (abroad, online or tanzania), country (where it takes place, if " +
              "abroad), pays (what it funds, as the notice says), summary (one line under 200 characters).\n" +
              "5. closing_date: the next closing date for applications as YYYY-MM-DD, only if it is stated and " +
              "applications are open or about to open; null if applications are closed or no date is given. " +
              "rolling: true only if applications are accepted at any time.\n" +
              "Use null for anything the notice does not state. Do not invent details.\n\n" +
              `Notice:\n${notice.text}`,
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
    employer: PROVIDERS[new URL(notice.url).host],
    summary: checked.summary,
    details: {},
    original_url: notice.url,
    language: "en",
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
