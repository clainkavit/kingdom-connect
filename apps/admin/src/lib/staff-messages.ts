import type { ResponseStatus } from "./admin-post-responses";
import { supabase } from "./supabase";

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

export type StaffThreadSummary = {
  threadId: string;
  memberName: string;
  username: string;
  opportunityTitle: string;
  responseStatus: ResponseStatus | null;
  lastBody: string;
  lastDeleted: boolean;
  lastFromMember: boolean;
  lastAt: Date;
  unread: boolean;
};

export type StaffAttachment = { id: string; fileName: string; path: string };

export type StaffMessage = {
  id: string;
  fromMember: boolean;
  /** The staff account that sent a staff message; staff only. */
  staffName: string | null;
  body: string;
  deleted: boolean;
  sentAt: Date;
  attachments: StaffAttachment[];
};

export type StaffThread = {
  id: string;
  memberId: string;
  memberName: string;
  username: string;
  opportunityId: string;
  opportunityTitle: string;
  responseStatus: ResponseStatus | null;
  canSend: boolean;
  messages: StaffMessage[];
};

export type SendResult =
  | "ok"
  | "empty"
  | "too_long"
  | "closed"
  | "contact_details"
  | "not_found"
  | "file_failed"
  | "failed";

export type StaffMessagesApi = {
  threads: () => Promise<StaffThreadSummary[]>;
  unreadCount: () => Promise<number>;
  load: (threadId: string) => Promise<StaffThread | null>;
  send: (threadId: string, body: string, file: File | null) => Promise<SendResult>;
  markRead: (threadId: string) => Promise<void>;
  fileLink: (path: string) => Promise<string | null>;
  subscribe: (threadId: string, onChange: () => void) => () => void;
};

/** Checked before sending; the server checks the same limits again. */
export function fileProblem(file: File): "too_large" | "wrong_type" | null {
  if (!(FILE_TYPES as readonly string[]).includes(file.type)) return "wrong_type";
  if (file.size > MAX_FILE_BYTES) return "too_large";
  return null;
}

type MessageRow = {
  id: string;
  sender_id: string | null;
  body: string;
  deleted_at: string | null;
  created_at: string;
  attachments: { id: string; storage_path: string; file_name: string }[];
};

/** O30: threads about admin posts, which every Administrator reads and answers as Kingdom Connect. */
export const staffMessagesApi: StaffMessagesApi = {
  async threads() {
    const { data, error } = await supabase.rpc("staff_threads");
    if (error) throw error;
    return (
      (data ?? []) as {
        thread_id: string;
        member_name: string;
        username: string;
        opportunity_title: string;
        response_status: ResponseStatus | null;
        last_body: string | null;
        last_deleted: boolean;
        last_from_member: boolean;
        last_message_at: string;
        unread: boolean;
      }[]
    ).map((r) => ({
      threadId: r.thread_id,
      memberName: r.member_name,
      username: r.username,
      opportunityTitle: r.opportunity_title,
      responseStatus: r.response_status,
      lastBody: r.last_body ?? "",
      lastDeleted: r.last_deleted,
      lastFromMember: r.last_from_member,
      lastAt: new Date(r.last_message_at),
      unread: r.unread,
    }));
  },

  async unreadCount() {
    const { data, error } = await supabase.rpc("staff_unread_thread_count");
    if (error) throw error;
    return (data as number | null) ?? 0;
  },

  async load(threadId) {
    const [details, messages, senders] = await Promise.all([
      supabase.rpc("staff_thread", { thread: threadId }).maybeSingle(),
      supabase
        .from("messages")
        .select(
          "id, sender_id, body, deleted_at, created_at, attachments:message_attachments(id, storage_path, file_name)",
        )
        .eq("thread_id", threadId)
        .order("created_at"),
      supabase.rpc("staff_message_senders", { thread: threadId }),
    ]);
    if (details.error) throw details.error;
    if (messages.error) throw messages.error;
    if (senders.error) throw senders.error;
    const d = details.data as {
      member_id: string;
      member_name: string;
      username: string;
      opportunity_id: string;
      opportunity_title: string;
      response_status: ResponseStatus | null;
      can_send: boolean;
    } | null;
    if (!d) return null;
    const names = new Map(
      ((senders.data ?? []) as { message_id: string; staff_name: string }[]).map((s) => [
        s.message_id,
        s.staff_name,
      ]),
    );
    return {
      id: threadId,
      memberId: d.member_id,
      memberName: d.member_name,
      username: d.username,
      opportunityId: d.opportunity_id,
      opportunityTitle: d.opportunity_title,
      responseStatus: d.response_status,
      canSend: d.can_send,
      messages: ((messages.data ?? []) as MessageRow[]).map((m) => ({
        id: m.id,
        fromMember: m.sender_id !== null,
        staffName: m.sender_id === null ? (names.get(m.id) ?? null) : null,
        body: m.body,
        deleted: m.deleted_at !== null,
        sentAt: new Date(m.created_at),
        attachments: m.attachments.map((a) => ({
          id: a.id,
          fileName: a.file_name,
          path: a.storage_path,
        })),
      })),
    };
  },

  async send(threadId, body, file) {
    const { data, error } = await supabase
      .rpc("send_staff_message", { thread: threadId, body: body.trim(), with_file: !!file })
      .maybeSingle();
    if (error || !data) return "failed";
    const sent = data as { result: SendResult; message_id: string | null };
    if (sent.result !== "ok" || !file || !sent.message_id) return sent.result;
    const path = `${threadId}/${sent.message_id}/${file.name.replace(/[^\w.-]+/g, "_")}`;
    const upload = await supabase.storage
      .from("message-files")
      .upload(path, file, { contentType: file.type });
    const attached =
      !upload.error &&
      !(
        await supabase.from("message_attachments").insert({
          message_id: sent.message_id,
          storage_path: path,
          file_name: file.name.slice(0, 200),
          mime: file.type,
          size: file.size,
        })
      ).error;
    if (attached) return "ok";
    await supabase
      .from("messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", sent.message_id);
    return "file_failed";
  },

  async markRead(threadId) {
    await supabase.rpc("mark_staff_thread_read", { thread: threadId });
  },

  async fileLink(path) {
    const { data } = await supabase.storage.from("message-files").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },

  subscribe(threadId, onChange) {
    const channel = supabase
      .channel(`staff-thread:${threadId}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` },
        onChange,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },
};
