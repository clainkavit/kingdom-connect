"use client";

import { useParams } from "next/navigation";
import { StaffThreadScreen } from "@/components/staff-messages";
import { staffMessagesApi } from "@/lib/staff-messages";

export default function StaffThreadPage() {
  const { id } = useParams<{ id: string }>();
  return <StaffThreadScreen key={id} id={id} api={staffMessagesApi} />;
}
