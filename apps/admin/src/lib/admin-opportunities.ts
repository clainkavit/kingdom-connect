import { supabase } from "./supabase";

export type OpportunityTab = "member" | "admin" | "public";

export type OpportunityStatus = "live" | "waiting" | "hidden" | "removed" | "closed";

export type OpportunityType =
  "job" | "partnership" | "collaboration" | "investment" | "tender" | "scholarship";

export type OpportunityRow = {
  id: string;
  title: string;
  type: OpportunityType;
  poster: string;
  status: OpportunityStatus;
  postedAt: Date;
  closingOn: string;
};

export type OpportunityPage = { rows: OpportunityRow[]; total: number };

export type AdminOpportunitiesApi = {
  list: (tab: OpportunityTab, query: string, page: number) => Promise<OpportunityPage>;
};

export const PAGE_SIZE = 20;

/** A22: every opportunity but drafts, by who posted it (O28). */
export const adminOpportunitiesApi: AdminOpportunitiesApi = {
  async list(tab, query, page) {
    const { data, error } = await supabase.rpc("admin_opportunities", {
      tab,
      query: query.trim() || null,
      page,
    });
    if (error) throw error;
    const rows = (data ?? []) as {
      id: string;
      title: string;
      type: OpportunityType;
      poster: string | null;
      status: OpportunityStatus;
      posted_at: string;
      closing_at: string;
      total: number;
    }[];
    return {
      total: rows[0]?.total ?? 0,
      rows: rows.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        poster: r.poster ?? "",
        status: r.status,
        postedAt: new Date(r.posted_at),
        closingOn: r.closing_at,
      })),
    };
  },
};
