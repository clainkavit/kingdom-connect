import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListingSource, PublicListing, PublicListingsApi } from "@/lib/public-listings";
import { PublicListingsScreen } from "./public-listings";

afterEach(cleanup);

const listing = (over: Partial<PublicListing> = {}): PublicListing => ({
  id: "l1",
  sourceId: "s-nest",
  sourceName: "NeST",
  kind: "tenders",
  title: "Constructions of Ikungi bus stand",
  employer: "IKUNGI DISTRICT COUNCIL",
  summary: "Works, Small Works",
  referenceNo: "84R5/2026/2027/W/01",
  posts: null,
  originalUrl: "https://nest.go.tz/tenders/published-tenders",
  language: "en",
  closingOn: "2026-12-12",
  feeNote: "Fees or bid security may apply. See the official notice.",
  translatedTitle: "Ujenzi wa stendi ya mabasi ya Ikungi",
  translatedSummary: null,
  suggestedRegionId: "r-singida",
  suggestedDistrictId: null,
  suggestedSectorId: "sec-construction",
  eligibility: null,
  eligibilityQuote: null,
  whoCanApply: null,
  suggestedLevel: null,
  suggestedFieldId: null,
  place: null,
  country: null,
  pays: null,
  rolling: false,
  ...over,
});

const job = listing({
  id: "l2",
  sourceId: "s-ajira",
  sourceName: "Ajira Portal",
  kind: "jobs",
  title: "Mwandishi mwendesha ofisi daraja la II",
  employer: "Halmashauri ya Wilaya ya Siha",
  summary: null,
  referenceNo: null,
  posts: 4,
  language: "sw",
  feeNote: null,
  translatedTitle: null,
  suggestedRegionId: null,
  suggestedSectorId: null,
});

const source = (over: Partial<ListingSource> = {}): ListingSource => ({
  id: "s-crdb",
  name: "CRDB Bank",
  kind: "jobs",
  pageUrl: "https://careers.crdbbank.co.tz/jobs",
  active: true,
  readerReady: true,
  lastRunAt: new Date("2026-11-28T05:40:00+03:00"),
  lastFound: 9,
  lastError: null,
  lastFilteredOut: null,
  ...over,
});

const fakeApi = (over: Partial<PublicListingsApi> = {}): PublicListingsApi => ({
  waiting: vi.fn().mockResolvedValue([listing(), job]),
  waitingCount: vi.fn().mockResolvedValue(2),
  sources: vi.fn().mockResolvedValue([source()]),
  options: vi.fn().mockResolvedValue({
    sectors: [
      { value: "sec-construction", label: "Construction" },
      { value: "sec-other", label: "Other" },
    ],
    regions: [
      { value: "r-singida", label: "Singida" },
      { value: "r-kilimanjaro", label: "Kilimanjaro" },
    ],
  }),
  districts: vi.fn().mockResolvedValue([{ value: "d-ikungi", label: "Ikungi" }]),
  fieldsOfStudy: vi.fn().mockResolvedValue([
    { value: "f-any", label: "Any field" },
    { value: "f-health", label: "Health and medicine" },
  ]),
  approveScholarship: vi.fn().mockResolvedValue({ result: "ok", featured: null }),
  addScholarship: vi.fn().mockResolvedValue({ result: "ok", featured: null }),
  slots: vi.fn().mockResolvedValue({ used: 2, limit: 5 }),
  approve: vi.fn().mockResolvedValue({ result: "ok", featured: null }),
  approveMany: vi
    .fn()
    .mockImplementation(async (ids: string[]) => ({ approved: ids, needsDetails: 0 })),
  discard: vi.fn().mockImplementation(async (ids: string[]) => ids.length),
  setActive: vi.fn().mockResolvedValue("ok"),
  addSource: vi.fn().mockResolvedValue("ok"),
  ...over,
});

const click = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })));
const type = (label: string, value: string) =>
  act(async () => fireEvent.change(screen.getByLabelText(label), { target: { value } }));

async function show(api: PublicListingsApi) {
  await act(async () => {
    render(<PublicListingsScreen api={api} />);
  });
}

describe("PublicListingsScreen queue (O20)", () => {
  it("lists waiting listings with their source, employer and closing date", async () => {
    await show(fakeApi());
    expect(screen.getByText("Constructions of Ikungi bus stand")).toBeTruthy();
    expect(screen.getByText("Ujenzi wa stendi ya mabasi ya Ikungi")).toBeTruthy();
    expect(screen.getByText(/NeST · IKUNGI DISTRICT COUNCIL · Closes/)).toBeTruthy();
    expect(screen.getByText("Mwandishi mwendesha ofisi daraja la II")).toBeTruthy();
  });

  it("filters by source and searches titles in either language", async () => {
    await show(fakeApi());
    await type("Source", "s-ajira");
    expect(screen.queryByText("Constructions of Ikungi bus stand")).toBeNull();
    expect(screen.getByText("Mwandishi mwendesha ofisi daraja la II")).toBeTruthy();
    await type("Source", "");
    await type("Search titles", "stendi");
    expect(screen.getByText("Constructions of Ikungi bus stand")).toBeTruthy();
    expect(screen.queryByText("Mwandishi mwendesha ofisi daraja la II")).toBeNull();
  });

  it("shows partial selection and clears it when the result filter changes", async () => {
    await show(fakeApi());
    const selectAll = screen.getByLabelText("Select all shown") as HTMLInputElement;
    await act(async () =>
      fireEvent.click(screen.getByLabelText("Select Constructions of Ikungi bus stand")),
    );
    expect(selectAll.indeterminate).toBe(true);
    await click("Clear selection");
    expect(selectAll.indeterminate).toBe(false);
    await act(async () => fireEvent.click(selectAll));
    await type("Source", "s-ajira");
    expect(selectAll.checked).toBe(false);
    expect(
      (screen.getByRole("button", { name: "Discard selected (0)" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("discards the ticked listings at once", async () => {
    const api = fakeApi();
    await show(api);
    expect(
      (screen.getByRole("button", { name: "Discard selected (0)" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await act(async () =>
      fireEvent.click(screen.getByLabelText("Select Constructions of Ikungi bus stand")),
    );
    await click("Discard selected (1)");
    expect(api.discard).toHaveBeenCalledWith(["l1"]);
    expect(screen.getByText("1 listing discarded.")).toBeTruthy();
    expect(screen.queryByText("Constructions of Ikungi bus stand")).toBeNull();
  });

  it("selects every shown listing", async () => {
    const api = fakeApi();
    await show(api);
    await act(async () => fireEvent.click(screen.getByLabelText("Select all shown")));
    await click("Discard selected (2)");
    expect(api.discard).toHaveBeenCalledWith(["l1", "l2"]);
    expect(screen.getByText("2 listings discarded.")).toBeTruthy();
    expect(screen.getByText("Nothing waiting")).toBeTruthy();
  });

  it("approves the ticked listings, keeping the ones that still need details ticked (O22)", async () => {
    const api = fakeApi({
      approveMany: vi.fn().mockResolvedValue({ approved: ["l1"], needsDetails: 1 }),
    });
    await show(api);
    expect(screen.getByText(/Jobs are approved as Full-time/)).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByLabelText("Select all shown")));
    await click("Approve selected (2)");
    expect(api.approveMany).toHaveBeenCalledWith(["l1", "l2"]);
    expect(
      screen.getByText(
        "1 listing approved and published. 1 still needs details, such as a region, sector or closing date, or is a scholarship. It stays ticked: open it to finish it.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Constructions of Ikungi bus stand")).toBeNull();
    expect(
      (screen.getByLabelText("Select Mwandishi mwendesha ofisi daraja la II") as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(screen.getByRole("button", { name: "Approve selected (1)" })).toBeTruthy();
  });

  it("shows 20 listings a page, with a choice of 10 or 50 and Previous and Next (O22)", async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      listing({ id: `p${i}`, title: `Listing ${i + 1}`, translatedTitle: null }),
    );
    await show(fakeApi({ waiting: vi.fn().mockResolvedValue(many) }));
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
    expect(screen.getByText("Listing 20")).toBeTruthy();
    expect(screen.queryByText("Listing 21")).toBeNull();
    expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await click("Next");
    expect(screen.getByText("Page 2 of 3")).toBeTruthy();
    expect(screen.getByText("Listing 21")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByLabelText("Select all shown")));
    expect(screen.getByRole("button", { name: "Discard selected (20)" })).toBeTruthy();
    await type("Show", "50");
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    expect(screen.getByText("Listing 45")).toBeTruthy();
    await type("Show", "10");
    await click("Next");
    await type("Search titles", "Listing 4");
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
  });

  it("says when nothing is waiting", async () => {
    await show(fakeApi({ waiting: vi.fn().mockResolvedValue([]) }));
    expect(screen.getByText("Nothing waiting")).toBeTruthy();
  });

  it("offers a retry when the queue fails to load", async () => {
    await show(fakeApi({ waiting: vi.fn().mockRejectedValue(new Error("down")) }));
    expect(screen.getByText("We couldn't load the public listings.")).toBeTruthy();
  });
});

describe("PublicListingsScreen review (O20)", () => {
  it("opens a tender with the suggestions filled in and the official link", async () => {
    await show(fakeApi());
    await click(/Constructions of Ikungi bus stand/);
    expect(
      screen.getByRole("link", { name: "Open the official notice" }).getAttribute("href"),
    ).toBe("https://nest.go.tz/tenders/published-tenders");
    expect((screen.getByLabelText("Title in Swahili") as HTMLInputElement).value).toBe(
      "Ujenzi wa stendi ya mabasi ya Ikungi",
    );
    expect((screen.getByLabelText("Region") as HTMLSelectElement).value).toBe("r-singida");
    expect((screen.getByLabelText("Sector") as HTMLSelectElement).value).toBe("sec-construction");
    expect((screen.getByLabelText("Fee note") as HTMLInputElement).value).toMatch(/bid security/);
    expect(screen.queryByLabelText("Employment type")).toBeNull();
    expect(screen.getByText("2 of 5 featured slots in use")).toBeTruthy();
  });

  it("approves with the choices made, features it, and goes back to the queue", async () => {
    const api = fakeApi();
    await show(api);
    await click(/Constructions of Ikungi bus stand/);
    await type("District", "d-ikungi");
    await type("Skills wanted", "civil works, masonry");
    await act(async () => fireEvent.click(screen.getByLabelText("Feature it")));
    await click("Approve and publish");
    expect(api.approve).toHaveBeenCalledWith(
      "l1",
      expect.objectContaining({
        regionId: "r-singida",
        districtId: "d-ikungi",
        sectorId: "sec-construction",
        skills: ["civil works", "masonry"],
        closingOn: "2026-12-12",
        feature: true,
      }),
    );
    expect(screen.getByText(/Published, but not featured/)).toBeTruthy();
    expect(screen.queryByText("Constructions of Ikungi bus stand")).toBeNull();
  });

  it("asks a job for its employment type and shows the server's answer", async () => {
    const api = fakeApi({
      approve: vi.fn().mockResolvedValue({ result: "employment_type", featured: null }),
    });
    await show(api);
    await click(/Mwandishi mwendesha/);
    expect(screen.getByText("No translation yet. Type one, or leave it empty.")).toBeTruthy();
    expect(screen.getByLabelText("Title in English")).toBeTruthy();
    expect(screen.getByLabelText("Employment type")).toBeTruthy();
    await click("Approve and publish");
    expect(screen.getByText("Choose an employment type.")).toBeTruthy();
  });

  it("cannot feature when the slots are full", async () => {
    await show(fakeApi({ slots: vi.fn().mockResolvedValue({ used: 5, limit: 5 }) }));
    await click(/Constructions of Ikungi bus stand/);
    expect((screen.getByLabelText("Feature it") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText("All featured slots are in use.")).toBeTruthy();
  });

  it("discards one listing from inside it", async () => {
    const api = fakeApi();
    await show(api);
    await click(/Mwandishi mwendesha/);
    await click("Discard");
    expect(api.discard).toHaveBeenCalledWith(["l2"]);
    expect(screen.getByText("1 listing discarded.")).toBeTruthy();
  });
});

describe("PublicListingsScreen sources (O20)", () => {
  const openSources = () =>
    act(async () => fireEvent.click(screen.getByRole("tab", { name: "Sources" })));

  it("shows each source's last run and error, and switches one off", async () => {
    const api = fakeApi({
      sources: vi
        .fn()
        .mockResolvedValue([
          source(),
          source({ id: "s-nest", name: "NeST", lastError: "nest.go.tz answered 500" }),
        ]),
    });
    await show(api);
    await openSources();
    expect(screen.getAllByText(/9 found/)).toHaveLength(2);
    expect(screen.getByText("The last run failed: nest.go.tz answered 500")).toBeTruthy();
    await act(async () =>
      fireEvent.click(screen.getAllByRole("button", { name: "Switch off" })[0]!),
    );
    expect(api.setActive).toHaveBeenCalledWith("s-crdb", false);
    expect(screen.getByRole("button", { name: "Switch on" })).toBeTruthy();
  });

  it("shows a company waiting for a developer without a switch", async () => {
    await show(
      fakeApi({
        sources: vi.fn().mockResolvedValue([
          source({
            id: "s-nmb",
            name: "NMB Bank",
            active: false,
            readerReady: false,
            lastRunAt: null,
          }),
        ]),
      }),
    );
    await openSources();
    expect(screen.getByText("Waiting for a developer")).toBeTruthy();
    expect(screen.getByText("Not read yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Switch on" })).toBeNull();
  });

  it("adds a company, refusing an address that is not https", async () => {
    const api = fakeApi();
    await show(api);
    await openSources();
    await type("Company name", "NMB Bank");
    await type("Careers page address", "nmbbank.co.tz/careers");
    await click("Add the company");
    expect(
      screen.getByText("Enter a name and a web address that starts with https://."),
    ).toBeTruthy();
    expect(api.addSource).not.toHaveBeenCalled();
    await type("Careers page address", "https://www.nmbbank.co.tz/careers");
    await click("Add the company");
    expect(api.addSource).toHaveBeenCalledWith({
      name: "NMB Bank",
      pageUrl: "https://www.nmbbank.co.tz/careers",
      kind: "jobs",
    });
    expect(screen.getByText("Saved. It shows as waiting for a developer.")).toBeTruthy();
  });
});

const scholarship = listing({
  id: "l3",
  sourceId: "s-cscuk",
  sourceName: "Commonwealth Scholarship Commission",
  kind: "scholarships",
  title: "Commonwealth Master's Scholarships 2027",
  employer: "Commonwealth Scholarship Commission",
  summary: "Full funding for a one-year Master's in the UK.",
  referenceNo: null,
  originalUrl: "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/",
  closingOn: "2027-03-01",
  feeNote: null,
  translatedTitle: "Ufadhili wa Commonwealth wa shahada ya uzamili 2027",
  suggestedRegionId: null,
  suggestedSectorId: null,
  eligibility: "unclear",
  eligibilityQuote: "Open to citizens of eligible Commonwealth countries.",
  whoCanApply: "A first degree and citizenship of an eligible Commonwealth country.",
  suggestedLevel: "masters",
  suggestedFieldId: "f-any",
  place: "abroad",
  country: "United Kingdom",
  pays: "Full funding",
});

describe("PublicListingsScreen scholarships (O24, OPP-10)", () => {
  it("marks a scholarship whose eligibility is unclear in the queue", async () => {
    await show(fakeApi({ waiting: vi.fn().mockResolvedValue([listing(), scholarship]) }));
    expect(screen.getByText("Eligibility unclear")).toBeTruthy();
  });

  it("opens a scholarship with the reader's answer, its quote and the drafted details", async () => {
    await show(fakeApi({ waiting: vi.fn().mockResolvedValue([scholarship]) }));
    await click(/Commonwealth Master's Scholarships 2027/);
    expect(screen.getByText("Unclear. Check the official notice before you approve.")).toBeTruthy();
    expect(screen.getByText("Open to citizens of eligible Commonwealth countries.")).toBeTruthy();
    expect((screen.getByLabelText("Provider") as HTMLInputElement).value).toBe(
      "Commonwealth Scholarship Commission",
    );
    expect((screen.getByLabelText("Level") as HTMLSelectElement).value).toBe("masters");
    expect((screen.getByLabelText("Field of study") as HTMLSelectElement).value).toBe("f-any");
    expect((screen.getByLabelText("Country") as HTMLInputElement).value).toBe("United Kingdom");
    expect((screen.getByLabelText("Who can apply") as HTMLTextAreaElement).value).toMatch(
      /first degree/,
    );
    expect(screen.queryByLabelText("Sector")).toBeNull();
    expect(screen.queryByLabelText("Region")).toBeNull();
  });

  it("flags a deadline conflict and requires a closing date before approval", async () => {
    const conflict = {
      ...scholarship,
      closingOn: null,
      deadlineReview: {
        card_date: "2027-01-05",
        notice_date: "2027-01-21",
        notice_rolling: false,
      },
    };
    const api = fakeApi({ waiting: vi.fn().mockResolvedValue([conflict]) });
    await show(api);
    expect(screen.getByText("Deadline needs review")).toBeTruthy();
    await click(/Commonwealth Master's Scholarships 2027/);
    expect(screen.getByText("Date on the source card")).toBeTruthy();
    expect(screen.getByText("Closing date from the notice")).toBeTruthy();
    expect((screen.getByLabelText("Closing date") as HTMLInputElement).value).toBe("");
    await click("Approve and publish");
    expect(api.approveScholarship).not.toHaveBeenCalled();
    await type("Closing date", "2027-03-01");
    await click("Approve and publish");
    expect(api.approveScholarship).toHaveBeenCalledWith(
      "l3",
      expect.objectContaining({ closingOn: "2027-03-01", rolling: false }),
    );
  });

  it("approves a scholarship with its own details", async () => {
    const api = fakeApi({ waiting: vi.fn().mockResolvedValue([scholarship]) });
    await show(api);
    await click(/Commonwealth Master's Scholarships 2027/);
    await type("Field of study", "f-health");
    await click("Approve and publish");
    expect(api.approveScholarship).toHaveBeenCalledWith(
      "l3",
      expect.objectContaining({
        provider: "Commonwealth Scholarship Commission",
        level: "masters",
        fieldId: "f-health",
        place: "abroad",
        country: "United Kingdom",
        pays: "Full funding",
        closingOn: "2027-03-01",
        rolling: false,
      }),
    );
    expect(api.approve).not.toHaveBeenCalled();
    expect(screen.getByText(/^Published\./)).toBeTruthy();
  });

  it("hides the closing date for a rolling one and shows the server's answer", async () => {
    const api = fakeApi({
      waiting: vi.fn().mockResolvedValue([scholarship]),
      approveScholarship: vi.fn().mockResolvedValue({ result: "place", featured: null }),
    });
    await show(api);
    await click(/Commonwealth Master's Scholarships 2027/);
    await act(async () => fireEvent.click(screen.getByLabelText("Rolling, no closing date")));
    expect(screen.queryByLabelText("Closing date")).toBeNull();
    await click("Approve and publish");
    expect(api.approveScholarship).toHaveBeenCalledWith(
      "l3",
      expect.objectContaining({ rolling: true }),
    );
    expect(
      screen.getByText("Choose where it takes place, and the country if it is abroad."),
    ).toBeTruthy();
  });

  it("refuses a closing date more than 12 months ahead before asking the server", async () => {
    const api = fakeApi({ waiting: vi.fn().mockResolvedValue([scholarship]) });
    await show(api);
    await click(/Commonwealth Master's Scholarships 2027/);
    await type("Closing date", "2099-01-01");
    await click("Approve and publish");
    expect(
      screen.getByText("Set a closing date no more than 12 months ahead, or tick Rolling."),
    ).toBeTruthy();
    expect(api.approveScholarship).not.toHaveBeenCalled();
  });

  it("shows how many notices a source filtered out", async () => {
    await show(
      fakeApi({
        sources: vi.fn().mockResolvedValue([
          source({
            id: "s-daad",
            name: "DAAD",
            kind: "scholarships",
            pageUrl: "https://www2.daad.de/x",
            lastFilteredOut: 4,
          }),
        ]),
      }),
    );
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Sources" })));
    expect(screen.getByText("Scholarships")).toBeTruthy();
    expect(
      screen.getByText("4 notices on the last run, because Tanzanians cannot apply"),
    ).toBeTruthy();
  });

  it("adds a scholarship by hand only with the Tanzanians can apply tick", async () => {
    const api = fakeApi();
    await show(api);
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Add a scholarship" })));
    await type("Title", "Chevening Scholarships 2027");
    await type("Link to the official notice", "https://www.chevening.org/scholarships/");
    await type("Provider", "Chevening");
    await type("Level", "masters");
    await type("Field of study", "f-any");
    await type("Where it takes place", "abroad");
    await type("Country", "United Kingdom");
    await type("Who can apply", "A degree and two years of work.");
    await type("Closing date", "2027-02-01");
    await click("Publish the scholarship");
    expect(
      screen.getByText("Tick that Tanzanians can apply, after checking the official notice."),
    ).toBeTruthy();
    expect(api.addScholarship).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(
        screen.getByLabelText("Tanzanians can apply. I checked the official notice."),
      ),
    );
    await click("Publish the scholarship");
    expect(api.addScholarship).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Chevening Scholarships 2027",
        originalUrl: "https://www.chevening.org/scholarships/",
        provider: "Chevening",
        tanzaniansCanApply: true,
        level: "masters",
        fieldId: "f-any",
        place: "abroad",
        country: "United Kingdom",
      }),
    );
    expect(screen.getByText(/^Published\./)).toBeTruthy();
  });
});
