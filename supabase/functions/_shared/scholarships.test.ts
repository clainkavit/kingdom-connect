import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CSCUK_LIST,
  FIELDS_OF_STUDY,
  geminiScholarshipRequest,
  readCscukLinks,
  readCscukNotice,
  readScholarshipCheck,
  scholarshipListing,
  type Notice,
} from "./scholarships.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../import-public-listings/fixtures/${name}`, import.meta.url), "utf8");

const MASTERS = "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/";
const FELLOWSHIPS =
  "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-fellowships-information-for-candidates/";

const answer = (body: Record<string, unknown>) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }],
});

const checked = (over: Record<string, unknown> = {}) =>
  readScholarshipCheck(
    answer({
      eligibility: "unclear",
      quote: "Open to citizens of eligible Commonwealth countries.",
      who_can_apply: "A first degree and citizenship of an eligible Commonwealth country.",
      level: "masters",
      field_of_study: "Any field",
      place: "abroad",
      country: "United Kingdom",
      pays: "Full funding",
      closing_date: "2027-10-20",
      rolling: false,
      summary: "Full-time taught Master's study at a UK university.",
      ...over,
    }),
  );

const notice = (over: Partial<Notice> = {}): Notice => ({
  url: MASTERS,
  slug: "commonwealth-masters-scholarships",
  title: "Commonwealth Master's Scholarships",
  text: "Commonwealth Master's Scholarships are for candidates from eligible countries.",
  countries: null,
  ...over,
});

describe("readCscukLinks (O25)", () => {
  it("keeps the programmes candidates apply to and drops the pages for hosts and universities", () => {
    const links = readCscukLinks(fixture("cscuk-list.html"));
    expect(links).toContain(MASTERS);
    expect(links).toContain(FELLOWSHIPS);
    expect(links.some((l) => l.includes("host-organisations"))).toBe(false);
    expect(links.some((l) => l.includes("about-us"))).toBe(false);
    expect(new Set(links).size).toBe(links.length);
  });

  it("reads the list the Commonwealth publishes", () => {
    expect(CSCUK_LIST).toBe("https://cscuk.fcdo.gov.uk/about-us/scholarships-and-fellowships/");
  });
});

describe("readCscukNotice (O25)", () => {
  it("reads the title, the eligible countries the page lists, and its text without markup", () => {
    const read = readCscukNotice(fixture("cscuk-masters.html"), MASTERS);
    expect(read.title).toBe("Commonwealth Master’s Scholarships");
    expect(read.slug).toBe("commonwealth-masters-scholarships");
    expect(read.countries).toContain("tanzania");
    expect(read.countries).toContain("kenya");
    expect(read.text).toMatch(/low and middle income Commonwealth countries/);
    expect(read.text).not.toMatch(/<|class=/);
  });

  it("knows when a page lists no countries", () => {
    const read = readCscukNotice(fixture("cscuk-fellowships.html"), FELLOWSHIPS);
    expect(read.title).toMatch(/^Commonwealth Fellowships/);
    expect(read.countries).toBeNull();
  });

  it("refuses a page it does not recognise, so the run is marked failed", () => {
    expect(() => readCscukNotice("<html><body>Maintenance</body></html>", MASTERS)).toThrow();
  });
});

describe("the eligibility check (O25, OPP-10)", () => {
  it("asks whether Tanzanians can apply, with the notice and the Field of study list", () => {
    const request = geminiScholarshipRequest(notice());
    const text = JSON.stringify(request);
    expect(text).toMatch(/Tanzania/);
    expect(text).toMatch(/eligible countries/);
    expect(request.generationConfig.responseSchema.properties.field_of_study.enum).toEqual(
      FIELDS_OF_STUDY,
    );
    expect(request.generationConfig.temperature).toBe(0);
  });

  it("reads an answer and drops values outside the lists", () => {
    const read = checked({ level: "diploma", field_of_study: "Astrology", place: "space" });
    expect(read.eligibility).toBe("unclear");
    expect(read.level).toBeUndefined();
    expect(read.field_of_study).toBeUndefined();
    expect(read.place).toBeUndefined();
    expect(read.who_can_apply).toMatch(/first degree/);
  });

  it("refuses an answer without a yes, no or unclear", () => {
    expect(() => readScholarshipCheck(answer({ eligibility: "maybe" }))).toThrow();
    expect(() => readScholarshipCheck({ candidates: [] })).toThrow();
  });
});

describe("scholarshipListing (O25, OPP-10)", () => {
  const today = "2026-12-03";

  it("trusts the page's own country list over the AI: Tanzania listed means yes", () => {
    const made = scholarshipListing(notice({ countries: ["kenya", "tanzania"] }), checked(), today);
    expect(made).not.toBe("filtered");
    expect(made).not.toBe("not_open");
    if (typeof made === "string") return;
    expect(made.eligibility).toBe("yes");
    expect(made.eligibility_quote).toBe(
      "Tanzania is on the eligible country list of the official page.",
    );
    expect(made.external_id).toBe("commonwealth-masters-scholarships:2027-10-20");
    expect(made.employer).toBe("Commonwealth Scholarship Commission");
    expect(made.level).toBe("masters");
    expect(made.field_of_study).toBe("Any field");
    expect(made.country).toBe("United Kingdom");
    expect(made.original_url).toBe(MASTERS);
    expect(made.language).toBe("en");
  });

  it("filters a notice whose country list leaves Tanzania out, whatever the AI said", () => {
    expect(
      scholarshipListing(
        notice({ countries: ["kenya", "india"] }),
        checked({ eligibility: "yes" }),
        today,
      ),
    ).toBe("filtered");
  });

  it("filters a notice the AI says Tanzanians cannot apply for", () => {
    expect(scholarshipListing(notice(), checked({ eligibility: "no" }), today)).toBe("filtered");
  });

  it("keeps an unclear one, with the sentence the answer rests on", () => {
    const made = scholarshipListing(notice(), checked(), today);
    if (typeof made === "string") throw new Error(made);
    expect(made.eligibility).toBe("unclear");
    expect(made.eligibility_quote).toBe("Open to citizens of eligible Commonwealth countries.");
  });

  it("does not list a programme that is closed or has no dates yet", () => {
    expect(scholarshipListing(notice(), checked({ closing_date: "2026-10-20" }), today)).toBe(
      "not_open",
    );
    expect(scholarshipListing(notice(), checked({ closing_date: null }), today)).toBe("not_open");
  });

  it("lists a rolling one without a closing date", () => {
    const made = scholarshipListing(
      notice(),
      checked({ closing_date: null, rolling: true }),
      today,
    );
    if (typeof made === "string") throw new Error(made);
    expect(made.rolling).toBe(true);
    expect(made.closing_on).toBeUndefined();
    expect(made.external_id).toBe("commonwealth-masters-scholarships:rolling");
  });
});

describe("FIELDS_OF_STUDY", () => {
  it("is the same list the database holds", () => {
    const migration = readFileSync(
      new URL("../../migrations/20261202120000_scholarships.sql", import.meta.url),
      "utf8",
    );
    const insert = migration.slice(migration.indexOf("insert into public.fields_of_study"));
    const names = [...insert.slice(0, insert.indexOf(";")).matchAll(/\('([^']+)', '/g)].map(
      (m) => m[1],
    );
    expect([...FIELDS_OF_STUDY].sort()).toEqual(names.sort());
  });
});
