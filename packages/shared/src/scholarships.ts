/** Scholarships and fellowships (OPP-10, PRD section 10). The database checks the same rules. */

export const scholarshipLevels = [
  "undergraduate",
  "masters",
  "phd",
  "short_programme",
  "non_degree",
] as const;
export type ScholarshipLevel = (typeof scholarshipLevels)[number];

export const scholarshipPlaces = ["abroad", "online", "tanzania"] as const;
export type ScholarshipPlace = (typeof scholarshipPlaces)[number];

export const scholarshipMaxMonths = 12;

const monthsAhead = (date: string, months: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

/** Dates are `YYYY-MM-DD` in Tanzania time. A rolling one needs no closing date. */
export function scholarshipClosingProblem(
  closing: string,
  rolling: boolean,
  today: string,
): "closing_date" | "closing_too_far" | null {
  if (rolling) return null;
  if (!closing || closing < today) return "closing_date";
  if (closing > monthsAhead(today, scholarshipMaxMonths)) return "closing_too_far";
  return null;
}
