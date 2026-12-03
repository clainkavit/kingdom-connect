"use client";

import { InvestorsScreen } from "@/components/investors";
import { MembersList, MembersTabs } from "@/components/members";
import { ScreenTitle } from "@/components/screens";
import { investorsApi } from "@/lib/investors";
import { useLanguage } from "@/lib/language";
import { membersApi } from "@/lib/members";

export default function MembersPage() {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle>{t.adminNavMembers}</ScreenTitle>
      <MembersTabs
        members={<MembersList api={membersApi} />}
        investors={<InvestorsScreen api={investorsApi} embedded />}
      />
    </div>
  );
}
