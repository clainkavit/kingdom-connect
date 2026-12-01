import { describe, expect, it } from "vitest";
import { listingTypes, postTypes } from "./opportunity-rules";
import { scholarshipClosingProblem, scholarshipLevels, scholarshipPlaces } from "./scholarships";

describe("scholarshipClosingProblem (OPP-10)", () => {
  const today = "2026-12-02";

  it("accepts a closing date up to 12 months ahead", () => {
    expect(scholarshipClosingProblem("2026-12-02", false, today)).toBeNull();
    expect(scholarshipClosingProblem("2027-12-02", false, today)).toBeNull();
  });

  it("refuses a closing date more than 12 months ahead", () => {
    expect(scholarshipClosingProblem("2027-12-03", false, today)).toBe("closing_too_far");
  });

  it("refuses a missing or past closing date", () => {
    expect(scholarshipClosingProblem("", false, today)).toBe("closing_date");
    expect(scholarshipClosingProblem("2026-12-01", false, today)).toBe("closing_date");
  });

  it("needs no closing date for a rolling one", () => {
    expect(scholarshipClosingProblem("", true, today)).toBeNull();
  });
});

describe("scholarship lists", () => {
  it("has the five levels and three places the database allows", () => {
    expect(scholarshipLevels).toEqual([
      "undergraduate",
      "masters",
      "phd",
      "short_programme",
      "non_degree",
    ]);
    expect(scholarshipPlaces).toEqual(["abroad", "online", "tanzania"]);
  });

  it("is a listing type members can never post", () => {
    expect(listingTypes).toContain("scholarship");
    expect(postTypes as readonly string[]).not.toContain("scholarship");
  });
});
