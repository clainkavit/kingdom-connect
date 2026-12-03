"use client";

import { useParams } from "next/navigation";
import { MemberScreen } from "@/components/members";
import { membersApi } from "@/lib/members";

export default function MemberPage() {
  const { id } = useParams<{ id: string }>();
  return <MemberScreen key={id} memberId={id} api={membersApi} />;
}
