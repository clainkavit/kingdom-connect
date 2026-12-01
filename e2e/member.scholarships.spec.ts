import { expect, test } from "@playwright/test";
import {
  addPublicListing,
  approveScholarshipListing,
  createMember,
  createStaff,
  signInAs,
} from "./helpers";

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("a Member filters for scholarships, sees level and field, and is sent to the official notice (O27, OPP-10)", async ({
  page,
}) => {
  const stamp = Date.now();
  const title = `Commonwealth Medical Scholarship ${stamp}`;
  const id = await addPublicListing("cscuk", {
    external_id: `e2e-scholarship-${stamp}`,
    title,
    employer: "Commonwealth Scholarship Commission",
    original_url: "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/",
    language: "en",
    closing_on: inDays(30),
    eligibility: "yes",
    eligibility_quote: "Tanzania is on the eligible country list of the official page.",
  });
  const staff = await createStaff(`Scholarship Approver ${stamp}`);
  expect(
    (
      await approveScholarshipListing(id, staff, {
        provider: "Commonwealth Scholarship Commission",
        level: "masters",
        field: "Health and medicine",
        country: "United Kingdom",
        who: `Medical graduates from Commonwealth countries ${stamp}.`,
        pays: "Full funding",
      })
    ).result,
  ).toBe("ok");

  const reader = await createMember(`e2e_scholar_${stamp}`);
  await signInAs(page, `e2e_scholar_${stamp}`, reader.email);
  await page.getByRole("link", { name: "Opportunities" }).first().click();
  await expect(page.getByRole("heading", { name: "Opportunities", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Scholarships" }).click();
  await page.getByRole("button", { name: /^Level/ }).click();
  await page.getByRole("option", { name: "Master's" }).click();
  await page.getByRole("button", { name: /^Field of study/ }).click();
  await page.getByRole("option", { name: "Health and medicine" }).click();

  const link = page.getByRole("link", { name: title });
  await expect(link).toBeVisible();
  await expect(page.getByText("Master's · Health and medicine").first()).toBeVisible();
  await expect(page.getByText("United Kingdom").first()).toBeVisible();
  await link.click();

  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(
    page.getByText("Public listing from Commonwealth Scholarship Commission").first(),
  ).toBeVisible();
  await expect(
    page.getByText(`Medical graduates from Commonwealth countries ${stamp}.`).first(),
  ).toBeVisible();
  await expect(page.getByText("Full funding").first()).toBeVisible();

  await page
    .context()
    .route("https://cscuk.fcdo.gov.uk/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>CSC</title>" }),
    );
  const opened = page.context().waitForEvent("page");
  await page.getByRole("button", { name: "Apply on the official site" }).click();
  await expect
    .poll(async () => (await opened).url())
    .toContain("cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships");
});
