import type { Language } from "@kingdom-connect/shared";
import { supabase } from "./supabase";

export type ResponseStatus = "new" | "shortlisted" | "declined" | "withdrawn" | "hired";

export type AdminPost = { id: string; title: string };

export type AdminPostResponse = {
  id: string;
  memberId: string;
  name: string;
  username: string;
  summary: string;
  kind: "application" | "interest";
  note: string;
  attachmentPath: string | null;
  status: ResponseStatus;
  sentAt: Date;
  /** The staff thread with this member about the post (O30). */
  threadId: string | null;
};

export type AdminPostResponsesApi = {
  /** The post, or null when it does not exist or is not an admin post. */
  post: (id: string) => Promise<AdminPost | null>;
  responses: (id: string, language: Language) => Promise<AdminPostResponse[]>;
  setStatus: (responseId: string, status: "shortlisted" | "declined") => Promise<boolean>;
  markHired: (responseId: string) => Promise<boolean>;
  fileLink: (path: string) => Promise<string | null>;
};

type ProfileRow = {
  member_id: string;
  headline: string | null;
  profession: string | null;
  region: { name_en: string; name_sw: string } | null;
};

/** A23: the responses to an admin post, which every Administrator reads and decides (O29). */
export const adminPostResponsesApi: AdminPostResponsesApi = {
  async post(id) {
    const { data, error } = await supabase
      .from("opportunities")
      .select("id, title, poster_staff_id")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data?.poster_staff_id ? { id: data.id, title: data.title } : null;
  },

  async responses(id, language) {
    const { data, error } = await supabase.rpc("responses_for_post", { opportunity: id });
    if (error) throw error;
    const rows = (data ?? []) as {
      response_id: string;
      member_id: string;
      member_name: string;
      kind: "application" | "interest";
      note: string | null;
      attachment_path: string | null;
      status: ResponseStatus;
      created_at: string;
    }[];
    const ids = rows.map((r) => r.member_id);
    const [members, profiles, threads] = ids.length
      ? await Promise.all([
          supabase.from("members").select("id, username").in("id", ids),
          supabase
            .from("profiles")
            .select("member_id, headline, profession, region:regions(name_en, name_sw)")
            .in("member_id", ids),
          supabase
            .from("message_threads")
            .select("id, member_a")
            .eq("opportunity_id", id)
            .eq("staff_side", true),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];
    const threadOf = new Map(
      ((threads.data ?? []) as { id: string; member_a: string }[]).map((t) => [t.member_a, t.id]),
    );
    const usernames = new Map(
      ((members.data ?? []) as { id: string; username: string }[]).map((m) => [m.id, m.username]),
    );
    const about = new Map(
      ((profiles.data ?? []) as unknown as ProfileRow[]).map((p) => [p.member_id, p]),
    );
    return rows.map((r) => {
      const p = about.get(r.member_id);
      const region = p?.region ? (language === "sw" ? p.region.name_sw : p.region.name_en) : null;
      return {
        id: r.response_id,
        memberId: r.member_id,
        name: r.member_name,
        username: usernames.get(r.member_id) ?? "",
        summary: [p?.headline || p?.profession, region].filter(Boolean).join(" · "),
        kind: r.kind,
        note: r.note ?? "",
        attachmentPath: r.attachment_path,
        status: r.status,
        sentAt: new Date(r.created_at),
        threadId: threadOf.get(r.member_id) ?? null,
      };
    });
  },

  async setStatus(responseId, status) {
    const { data, error } = await supabase.rpc("set_response_status", {
      response: responseId,
      next_status: status,
    });
    return !error && data === "ok";
  },

  async markHired(responseId) {
    const { data, error } = await supabase.rpc("mark_hired", { response: responseId });
    return !error && data === "ok";
  },

  async fileLink(path) {
    const { data } = await supabase.storage.from("response-files").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },
};
