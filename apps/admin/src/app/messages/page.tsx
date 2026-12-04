"use client";

import { StaffInbox } from "@/components/staff-messages";
import { staffMessagesApi } from "@/lib/staff-messages";

export default function StaffInboxPage() {
  return <StaffInbox api={staffMessagesApi} />;
}
