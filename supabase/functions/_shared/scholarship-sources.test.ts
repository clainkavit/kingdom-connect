import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkCollectorKey, cleanLinks, keyed } from "./scholarship-links.ts";
import {
  daadDetailUrl,
  geminiScholarshipRequest,
  htmlText,
  moeAssetId,
  moeClosingHint,
  moeLanguage,
  moeScholarshipListing,
  readDaadNotice,
  readScholarshipCheck,
  scholarshipListing,
} from "./scholarships.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../import-public-listings/fixtures/${name}`, import.meta.url), "utf8");

const DAAD =
  "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=213&detail=50026397";
const MOE =
  "https://www.moe.go.tz/cms-media?url=https%3A%2F%2Fcms.moe.go.tz%2Fmedia-assets%2F01M6G5D35XQ65P70TPJN0GHB2C%2Fpreview&download=1&filename=call-for-applications-for-scholarship-opportunities-for-tanzanian-applicants.pdf";

describe("readDaadNotice (O26)", () => {
  it("reads the title, the countries that may apply, and the announcement PDF", () => {
    const read = readDaadNotice(fixture("daad-detail.html"), DAAD);
    expect(read.title).toBe(
      "Helmut-Schmidt-Programme (Master’s Scholarships for Public Policy and Good Governance - PPGG)",
    );
    expect(read.slug).toBe("50026397");
    expect(read.countries).toContain("tanzania");
    expect(read.countries).toContain("kenya");
    expect(read.announcement).toBe(
      "https://static.daad.de/media/daad_de/pdfs_nicht_barrierefrei/in-deutschland-studieren-forschen-lehren/daad_helmut_schmidt_programme_current_announcement.pdf",
    );
    expect(read.text).toMatch(/future leaders from developing and emerging countries/);
  });

  it("refuses a page it does not recognise", () => {
    expect(() => readDaadNotice("<html><body>Wartung</body></html>", DAAD)).toThrow();
  });

  it("keeps German and French letters written as HTML codes", () => {
    expect(
      htmlText(
        "Heinrich B&ouml;ll &amp; Universit&auml;t M&#252;nchen &bdquo;Stra&szlig;e&ldquo; caf&eacute; &#x2013; ok",
      ),
    ).toBe("Heinrich Böll & Universität München „Straße“ café – ok");
  });

  it("keeps one address per scholarship, with Tanzania as the country of origin", () => {
    expect(
      daadDetailUrl(
        "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=213&subjectGrps=&daad=&intention=&q=&page=1&lang=en&sd=1&detail=50026397&page=1",
      ),
    ).toBe(DAAD);
    expect(daadDetailUrl("https://www2.daad.de/deutschland/")).toBeNull();
  });
});

describe("Ministry of Education notices (O26)", () => {
  it("turns the list's deadline into a date, and a dash into none", () => {
    expect(moeClosingHint("February 15, 2027 at 8:00 AM")).toBe("2027-02-15");
    expect(moeClosingHint("January 5, 2027")).toBe("2027-01-05");
    expect(moeClosingHint("-")).toBeNull();
    expect(moeClosingHint(undefined)).toBeNull();
    expect(moeClosingHint("February 30, 2027")).toBeNull();
  });

  it("names a notice by its file, so the same PDF is never checked twice", () => {
    expect(moeAssetId(MOE)).toBe("01M6G5D35XQ65P70TPJN0GHB2C");
  });

  it("tells a Swahili title from an English one", () => {
    expect(moeLanguage("UFADHILI WA MASOMO UNAOTOLEWA NA SERIKALI YA JAPAN")).toBe("sw");
    expect(moeLanguage("CALL FOR APPLICATIONS FOR SCHOLARSHIP OPPORTUNITIES")).toBe("en");
  });
});

describe("Ministry card/PDF deadline reconciliation (O26, OPP-10)", () => {
  const notice = {
    url: MOE,
    slug: "01M780AKYNMRE18S9KHETJZGJW",
    title: "Nagoya G30 undergraduate scholarship",
    text: "",
    countries: null,
  };
  const checked = { eligibility: "yes" as const, closing_date: "2027-01-21", rolling: false };
  const card = "2027-01-05";
  const today = "2026-12-29";

  it("keeps a matching deadline and the original listing identity", () => {
    expect(
      moeScholarshipListing(notice, { ...checked, closing_date: card }, card, today),
    ).toMatchObject({ external_id: `${notice.slug}:${card}`, closing_on: card, details: {} });
  });

  it("keeps the Nagoya opening-date conflict visible with no automatic expiry", () => {
    for (const date of [today, "2027-01-06"]) {
      const made = moeScholarshipListing(notice, checked, card, date);
      expect(made).toMatchObject({
        external_id: `${notice.slug}:${card}`,
        rolling: false,
        details: {
          deadline_review: { card_date: card, notice_date: "2027-01-21", notice_rolling: false },
        },
      });
      if (typeof made === "string") throw new Error(made);
      expect(made.closing_on).toBeUndefined();
    }
  });

  it("does not trust a later card when the PDF deadline is already past", () => {
    const made = moeScholarshipListing(
      notice,
      { ...checked, closing_date: "2026-12-20" },
      card,
      today,
    );
    expect(made).toMatchObject({
      details: { deadline_review: { card_date: card, notice_date: "2026-12-20" } },
      closing_on: undefined,
    });
  });

  it("requires review when the PDF gives no valid closing date or claims rolling", () => {
    for (const closing_date of [undefined, "2027-02-30"]) {
      const made = moeScholarshipListing(notice, { ...checked, closing_date }, card, today);
      expect(made).toMatchObject({
        closing_on: undefined,
        details: { deadline_review: { card_date: card, notice_date: null } },
      });
    }
    expect(moeScholarshipListing(notice, { ...checked, rolling: true }, card, today)).toMatchObject(
      {
        closing_on: undefined,
        rolling: false,
        details: {
          deadline_review: { notice_rolling: true },
        },
      },
    );
  });

  it("does not queue genuinely expired or ineligible notices", () => {
    expect(moeScholarshipListing(notice, checked, card, "2027-01-22")).toBe("not_open");
    expect(moeScholarshipListing(notice, { ...checked, eligibility: "no" }, card, today)).toBe(
      "filtered",
    );
  });
});

describe("the AI check with a PDF (O26)", () => {
  it("sends the notice's PDF along with what the page says", () => {
    const request = geminiScholarshipRequest(
      {
        url: MOE,
        slug: "x",
        title: "Swiss Government Excellence Scholarship",
        text: "",
        countries: null,
      },
      "JVBERi0xLjQK",
    );
    expect(request.contents[0]!.parts[0]).toEqual({
      inline_data: { mime_type: "application/pdf", data: "JVBERi0xLjQK" },
    });
    expect(JSON.stringify(request)).toMatch(/provider/);
  });

  it("tells the AI today's date and asks for the next date of a yearly deadline", () => {
    const text = JSON.stringify(
      geminiScholarshipRequest(
        {
          url: MOE,
          slug: "x",
          title: "PhD scholarship",
          text: "Deadline: 1 March each year.",
          countries: null,
        },
        undefined,
        "2026-12-03",
      ),
    );
    expect(text).toMatch(/Today is 2026-12-03/);
    expect(text).toMatch(/each year/);
  });

  it("names the provider the AI found when the page does not", () => {
    const checked = readScholarshipCheck({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  eligibility: "yes",
                  provider: "Nagoya University",
                  closing_date: "2027-01-21",
                  rolling: false,
                }),
              },
            ],
          },
        },
      ],
    });
    const made = scholarshipListing(
      { url: MOE, slug: "01M6G5D35XQ65P70TPJN0GHB2C", title: "Nagoya", text: "", countries: null },
      checked,
      "2026-12-03",
    );
    if (typeof made === "string") throw new Error(made);
    expect(made.employer).toBe("Nagoya University");
  });
});

describe("links from the GitHub Actions collector (O26)", () => {
  it("accepts only the shared key", () => {
    expect(checkCollectorKey("s3cret-key-value", "s3cret-key-value")).toBe(true);
    expect(checkCollectorKey("wrong-key-value!", "s3cret-key-value")).toBe(false);
    expect(checkCollectorKey("", "s3cret-key-value")).toBe(false);
    expect(checkCollectorKey("anything", undefined)).toBe(false);
  });

  it("keeps each source's own notice links, once, and drops anything else", () => {
    const kept = cleanLinks("moe", [
      { url: MOE, title: " CALL FOR APPLICATIONS ", closing_hint: "February 15, 2027" },
      { url: MOE, title: "the same again" },
      { url: "https://evil.example/x.pdf", title: "Somewhere else" },
      { url: "http://www.moe.go.tz/cms-media?x", title: "Not secure" },
      { title: "No address" },
    ]);
    expect(kept).toEqual([
      { url: MOE, title: "CALL FOR APPLICATIONS", closing_hint: "February 15, 2027" },
    ]);
    expect(cleanLinks("daad", [{ url: DAAD, title: "PPGG" }])).toHaveLength(1);
    expect(cleanLinks("daad", [{ url: MOE, title: "wrong source" }])).toHaveLength(0);
  });

  it("names each link by its file or scholarship id, with one DAAD address per scholarship", () => {
    expect(keyed("moe", [{ url: MOE, title: "Call" }])).toEqual([
      { url: MOE, title: "Call", key: "01M6G5D35XQ65P70TPJN0GHB2C" },
    ]);
    expect(
      keyed("daad", [
        { url: `${DAAD}&page=1&lang=en`, title: "PPGG" },
        { url: "https://www2.daad.de/deutschland/", title: "No scholarship" },
      ]),
    ).toEqual([{ url: DAAD, title: "PPGG", key: "50026397" }]);
  });

  it("refuses an unknown source and caps how many links one run sends", () => {
    expect(() => cleanLinks("nest", [])).toThrow();
    const many = Array.from({ length: 400 }, (_, n) => ({ url: `${DAAD}${n}`, title: `t${n}` }));
    expect(cleanLinks("daad", many)).toHaveLength(300);
  });
});
