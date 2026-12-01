import type {
  EmploymentType,
  Language,
  ListingType,
  OpportunityType,
  ScholarshipLevel,
  ScholarshipPlace,
} from "@kingdom-connect/shared";
import { regionOptions, sectorOptions, type Option } from "./registration";
import { parseReason, type ScanReason } from "./scan";
import { supabase } from "./supabase";

export const OPPORTUNITY_PAGE = 20;

export type PostKind = OpportunityType | "tender" | "scholarship";

export type OpportunityFilters = {
  /** Search words; every word must appear in the post. */
  q?: string;
  kind?: PostKind;
  region?: string;
  remoteOnly?: boolean;
  sector?: string;
  employment?: EmploymentType;
  postedWithin?: number;
  /** O27: scholarships only. */
  level?: ScholarshipLevel;
  field?: string;
};

type Named = { en: string; sw: string };

/** O27: what a Scholarship / Fellowship adds to a post (OPP-10). */
export type ScholarshipInfo = {
  provider: string;
  level: ScholarshipLevel;
  fieldId: string;
  field: Named;
  place: ScholarshipPlace;
  country: string | null;
  pays: string | null;
  whoCanApply: string;
  rolling: boolean;
};

export type OpportunityCard = {
  id: string;
  type: ListingType;
  title: string;
  role: string | null;
  employmentType: EmploymentType | null;
  remote: boolean;
  region: Named | null;
  district: Named | null;
  /** Null for a Scholarship / Fellowship, which has a field of study instead (OPP-10). */
  sector: Named | null;
  closingAt: string;
  featured: boolean;
  posterId: string | null;
  posterName: string;
  isMine: boolean;
  skills: string[];
  /** O11: how many of the post's skills the member has, on list rows only. */
  skillsMatched?: number;
  skillsTotal?: number;
  /** List rows only: when it was published, its description on one line (cut short), and the member's skills it asks for. */
  publishedAt?: string;
  summary?: string;
  skillsMine?: string[];
  /** List rows only: the poster is a Verified Business (Level 2 or 3), shown only when their profile is. */
  posterVerified?: boolean;
  /** List rows only: Scan's top two reasons, when Scan would list the post for this member. */
  reasons?: ScanReason[];
  /** O21: the source of a public listing (NeST, Ajira, a company); members apply on its official site. */
  publicSource?: string | null;
  scholarship?: ScholarshipInfo | null;
};

export type OpportunityDetail = OpportunityCard & {
  description: string;
  status: string;
  readOnly: boolean;
  /** O21: a public listing's notice; only verified members get the link. */
  officialUrl?: string | null;
  officialSearch?: string | null;
  feeNote?: string | null;
};

export type TenderDetails = {
  issuingOrg: string;
  referenceNo: string | null;
  scope: string;
  eligibility: string | null;
  requiredDocuments: string[];
  closingTime: string | null;
  estimatedValue: number | null;
  documentPath: string | null;
};

/** O10: one saved post. A hidden or removed one keeps its place but shows nothing of itself. */
export type SavedPost = {
  id: string;
  savedAt: string;
  available: boolean;
  open: boolean;
  card: OpportunityCard | null;
};

export type OpportunityBrowseApi = {
  list: (filters: OpportunityFilters, page: number, best: boolean) => Promise<OpportunityCard[]>;
  mySkillCount: () => Promise<number>;
  savedIds: () => Promise<string[]>;
  setSaved: (id: string, saved: boolean) => Promise<boolean>;
  saved: () => Promise<SavedPost[]>;
  detail: (id: string) => Promise<OpportunityDetail | null>;
  tender: (id: string) => Promise<TenderDetails | null>;
  documentLink: (path: string) => Promise<string | null>;
  sectors: (language: Language) => Promise<Option[]>;
  regions: (language: Language) => Promise<Option[]>;
  fieldsOfStudy: (language: Language) => Promise<Option[]>;
};

export type CardRow = {
  id: string;
  type: ListingType;
  title: string;
  role: string | null;
  employment_type: EmploymentType | null;
  remote: boolean;
  region_en: string | null;
  region_sw: string | null;
  district_en: string | null;
  district_sw: string | null;
  sector_en: string;
  sector_sw: string;
  closing_at: string;
  featured: boolean;
  poster_id: string | null;
  poster_name: string;
  is_mine: boolean;
  skills: string[] | null;
  skills_total?: number;
  skills_matched?: number;
  published_at?: string | null;
  summary?: string | null;
  skills_mine?: string[] | null;
  poster_verified?: boolean | null;
  reasons?: { code: string; detail: { skills?: string[]; kind?: string } }[] | null;
  public_source?: string | null;
  scholarship?: {
    provider: string;
    level: ScholarshipLevel;
    field_id: string;
    field_en: string;
    field_sw: string;
    place: ScholarshipPlace;
    country: string | null;
    pays: string | null;
    who_can_apply: string;
    rolling: boolean;
  } | null;
};

const named = (en: string | null, sw: string | null): Named | null =>
  en ? { en, sw: sw ?? en } : null;

export const card = (r: CardRow): OpportunityCard => ({
  id: r.id,
  type: r.type,
  title: r.title,
  role: r.role,
  employmentType: r.employment_type,
  remote: r.remote,
  region: named(r.region_en, r.region_sw),
  district: named(r.district_en, r.district_sw),
  sector: r.sector_en && r.sector_sw ? { en: r.sector_en, sw: r.sector_sw } : null,
  closingAt: r.closing_at,
  featured: r.featured,
  posterId: r.poster_id,
  posterName: r.poster_name,
  isMine: r.is_mine,
  skills: r.skills ?? [],
  skillsMatched: r.skills_matched,
  skillsTotal: r.skills_total,
  publishedAt: r.published_at ?? undefined,
  summary: r.summary ?? undefined,
  skillsMine: r.skills_mine ?? undefined,
  posterVerified: r.poster_verified ?? undefined,
  reasons: r.reasons
    ? r.reasons.map(parseReason).filter((x): x is ScanReason => x !== null)
    : undefined,
  publicSource: r.public_source ?? null,
  scholarship: r.scholarship
    ? {
        provider: r.scholarship.provider,
        level: r.scholarship.level,
        fieldId: r.scholarship.field_id,
        field: { en: r.scholarship.field_en, sw: r.scholarship.field_sw },
        place: r.scholarship.place,
        country: r.scholarship.country,
        pays: r.scholarship.pays,
        whoCanApply: r.scholarship.who_can_apply,
        rolling: r.scholarship.rolling,
      }
    : null,
});

/** S16 and S17 (O02): published open posts, featured first; one post with its tender fields (O04). */
export const opportunityBrowseApi: OpportunityBrowseApi = {
  async mySkillCount() {
    const { data, error } = await supabase.rpc("my_skill_count");
    if (error) throw error;
    return (data as number | null) ?? 0;
  },

  async list(filters, page, best) {
    const { data, error } = await supabase.rpc("opportunity_list", {
      kind: filters.kind ?? null,
      region: filters.region ?? null,
      remote_only: filters.remoteOnly ?? false,
      sector: filters.sector ?? null,
      employment: filters.employment ?? null,
      posted_within: filters.postedWithin ?? null,
      page,
      best,
      q: filters.q?.trim() || null,
      level: filters.level ?? null,
      field: filters.field ?? null,
    });
    if (error) throw error;
    return (data as CardRow[]).map(card);
  },

  async savedIds() {
    const { data, error } = await supabase.from("saved_opportunities").select("opportunity_id");
    if (error) throw error;
    return (data as { opportunity_id: string }[]).map((r) => r.opportunity_id);
  },

  async setSaved(id, saved) {
    const { error } = saved
      ? await supabase.from("saved_opportunities").insert({ opportunity_id: id })
      : await supabase.from("saved_opportunities").delete().eq("opportunity_id", id);
    return !error || error.code === "23505";
  },

  async saved() {
    const { data, error } = await supabase.rpc("saved_opportunities");
    if (error) throw error;
    return (data as (CardRow & { saved_at: string; available: boolean; open: boolean })[]).map(
      (r) => ({
        id: r.id,
        savedAt: r.saved_at,
        available: r.available,
        open: r.open,
        card: r.available ? card(r) : null,
      }),
    );
  },

  async detail(id) {
    const { data, error } = await supabase.rpc("opportunity_detail", { opportunity: id });
    if (error) throw error;
    const row = (
      data as (CardRow & {
        description: string;
        status: string;
        read_only: boolean;
        official_url?: string | null;
        official_search?: string | null;
        fee_note?: string | null;
      })[]
    )[0];
    if (!row) return null;
    return {
      ...card(row),
      description: row.description,
      status: row.status,
      readOnly: row.read_only,
      officialUrl: row.official_url ?? null,
      officialSearch: row.official_search ?? null,
      feeNote: row.fee_note ?? null,
    };
  },

  async fieldsOfStudy(language) {
    const { data, error } = await supabase
      .from("fields_of_study")
      .select("id, name_en, name_sw")
      .order(language === "sw" ? "name_sw" : "name_en");
    if (error) throw error;
    return (data as { id: string; name_en: string; name_sw: string }[]).map((r) => ({
      value: r.id,
      label: language === "sw" ? r.name_sw : r.name_en,
    }));
  },

  async tender(id) {
    const { data, error } = await supabase.rpc("opportunity_tender", { opportunity: id });
    if (error) throw error;
    const row = (
      data as {
        issuing_org: string;
        reference_no: string | null;
        scope: string;
        eligibility: string | null;
        required_documents: string[] | null;
        closing_time: string | null;
        estimated_value_tzs: number | null;
        document_path: string | null;
      }[]
    )[0];
    if (!row) return null;
    return {
      issuingOrg: row.issuing_org,
      referenceNo: row.reference_no,
      scope: row.scope,
      eligibility: row.eligibility,
      requiredDocuments: row.required_documents ?? [],
      closingTime: row.closing_time,
      estimatedValue: row.estimated_value_tzs,
      documentPath: row.document_path,
    };
  },

  async documentLink(path) {
    const { data } = await supabase.storage.from("tender-documents").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },

  sectors: sectorOptions,
  regions: regionOptions,
};
