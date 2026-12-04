"use client";

import { AdminOpportunities } from "@/components/admin-opportunities";
import { adminOpportunitiesApi } from "@/lib/admin-opportunities";

export default function OpportunitiesPage() {
  return <AdminOpportunities api={adminOpportunitiesApi} />;
}
