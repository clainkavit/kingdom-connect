"use client";

import { useParams } from "next/navigation";
import { AdminPostResponses } from "@/components/admin-post-responses";
import { adminPostResponsesApi } from "@/lib/admin-post-responses";

export default function AdminPostResponsesPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminPostResponses key={id} id={id} api={adminPostResponsesApi} />;
}
