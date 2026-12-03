import { supabase } from "./supabase";

export type MemberStatus =
  "signed_in" | "pending" | "approved" | "rejected" | "suspended" | "deactivated";

export type StatusFilter = "verified" | "waiting" | "rejected" | "suspended";

export type MemberRow = {
  memberId: string;
  name: string;
  username: string;
  status: MemberStatus;
  level: number;
  regionEn: string | null;
  regionSw: string | null;
  joinedAt: Date;
};

export type MemberPage = { rows: MemberRow[]; total: number };

export type VerificationEntry = {
  requestId: string;
  level: number;
  business: boolean;
  status: "pending" | "approved" | "rejected" | "expired";
  reason: string | null;
  reviewer: string | null;
  submittedAt: Date | null;
  decidedAt: Date | null;
};

export type ReportEntry = {
  referenceNo: string;
  targetType: string;
  reason: string;
  status: string;
  reportedAt: Date;
};

export type ActionEntry = {
  action: string;
  note: string;
  memberMessage: string | null;
  automatic: boolean;
  staff: string;
  at: Date;
};

export type MemberDetail = {
  memberId: string;
  name: string;
  username: string;
  status: MemberStatus;
  postingPaused: boolean;
  level: number;
  regionEn: string | null;
  regionSw: string | null;
  districtEn: string | null;
  districtSw: string | null;
  joinedAt: Date;
  verifications: VerificationEntry[];
  reports: ReportEntry[];
  actions: ActionEntry[];
};

export type Contact = { phone: string | null; email: string | null };

export type SuspendAction = "suspend_posting" | "suspend_account";

export type ChangeResult =
  | "ok"
  | "note_required"
  | "message_required"
  | "not_approved"
  | "already_paused"
  | "not_paused"
  | "not_suspended"
  | "failed";

export type MembersApi = {
  search: (query: string, status: StatusFilter | null, page: number) => Promise<MemberPage>;
  member: (memberId: string) => Promise<MemberDetail | null>;
  contact: (memberId: string) => Promise<Contact | null>;
  suspend: (
    memberId: string,
    action: SuspendAction,
    note: string,
    memberMessage: string,
  ) => Promise<ChangeResult>;
  liftPostingPause: (memberId: string, note: string) => Promise<ChangeResult>;
  reinstate: (memberId: string, note: string) => Promise<ChangeResult>;
};

export const PAGE_SIZE = 20;

const date = (value: string | null | undefined) => (value ? new Date(value) : null);

type Raw = Record<string, unknown>;

export function toDetail(raw: Raw): MemberDetail {
  const list = (key: string) => (raw[key] as Raw[] | null) ?? [];
  return {
    memberId: raw.member_id as string,
    name: (raw.full_name as string | null) ?? "",
    username: raw.username as string,
    status: raw.status as MemberStatus,
    postingPaused: Boolean(raw.posting_paused),
    level: (raw.level as number) ?? 0,
    regionEn: (raw.region_en as string | null) ?? null,
    regionSw: (raw.region_sw as string | null) ?? null,
    districtEn: (raw.district_en as string | null) ?? null,
    districtSw: (raw.district_sw as string | null) ?? null,
    joinedAt: new Date(raw.joined_at as string),
    verifications: list("verifications").map((v) => ({
      requestId: v.request_id as string,
      level: v.level as number,
      business: Boolean(v.business),
      status: v.status as VerificationEntry["status"],
      reason: (v.reason as string | null) ?? null,
      reviewer: (v.reviewer as string | null) ?? null,
      submittedAt: date(v.submitted_at as string | null),
      decidedAt: date(v.decided_at as string | null),
    })),
    reports: list("reports").map((r) => ({
      referenceNo: r.reference_no as string,
      targetType: r.target_type as string,
      reason: r.reason as string,
      status: r.status as string,
      reportedAt: new Date(r.reported_at as string),
    })),
    actions: list("actions").map((a) => ({
      action: a.action as string,
      note: a.note as string,
      memberMessage: (a.member_message as string | null) ?? null,
      automatic: Boolean(a.automatic),
      staff: (a.staff as string | null) ?? "",
      at: new Date(a.at as string),
    })),
  };
}

const knownError = (message: string): ChangeResult => {
  if (message.includes("note_required")) return "note_required";
  if (message.includes("not_paused")) return "not_paused";
  if (message.includes("not_suspended")) return "not_suspended";
  return "failed";
};

/** A09: any member for staff, with contact details only on request (R32). */
export const membersApi: MembersApi = {
  async search(query, status, page) {
    const { data, error } = await supabase.rpc("admin_member_search", {
      query: query.trim() || null,
      status_filter: status,
      page,
    });
    if (error) throw error;
    const rows = (data ?? []) as {
      member_id: string;
      full_name: string | null;
      username: string;
      status: MemberStatus;
      level: number;
      region_en: string | null;
      region_sw: string | null;
      joined_at: string;
      total: number;
    }[];
    return {
      total: rows[0]?.total ?? 0,
      rows: rows.map((r) => ({
        memberId: r.member_id,
        name: r.full_name ?? "",
        username: r.username,
        status: r.status,
        level: r.level,
        regionEn: r.region_en,
        regionSw: r.region_sw,
        joinedAt: new Date(r.joined_at),
      })),
    };
  },

  async member(memberId) {
    const { data, error } = await supabase.rpc("admin_member", { member: memberId });
    if (error) throw error;
    return data ? toDetail(data as Raw) : null;
  },

  async contact(memberId) {
    const { data, error } = await supabase.rpc("admin_member_contact", { member: memberId });
    if (error) throw error;
    const row = (data as { phone: string | null; email: string | null }[] | null)?.[0];
    return row ? { phone: row.phone, email: row.email } : null;
  },

  async suspend(memberId, action, note, memberMessage) {
    const { data, error } = await supabase.rpc("suspend_member", {
      member: memberId,
      action,
      note,
      member_message: memberMessage,
    });
    if (error) return "failed";
    return data as ChangeResult;
  },

  async liftPostingPause(memberId, note) {
    const { error } = await supabase.rpc("lift_posting_pause", { member: memberId, note });
    return error ? knownError(error.message) : "ok";
  },

  async reinstate(memberId, note) {
    const { error } = await supabase.rpc("reinstate_account", { member: memberId, note });
    return error ? knownError(error.message) : "ok";
  },
};
