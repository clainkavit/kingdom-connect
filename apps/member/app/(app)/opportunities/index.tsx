import { POSTER_LEVEL } from "@kingdom-connect/shared";
import { useLocalSearchParams } from "expo-router";
import { OpportunitiesList } from "../../../src/components/opportunities";
import { dashboardApi } from "../../../src/lib/dashboard";
import { jobAlertsApi } from "../../../src/lib/job-alerts";
import { opportunityBrowseApi } from "../../../src/lib/opportunity-browse";

const canPost = () =>
  dashboardApi.welcome().then((w) => !!w && w.level >= POSTER_LEVEL && !w.postingPaused);

export default function OpportunitiesScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const initialKind = kind === "tender" ? kind : undefined;
  return (
    <OpportunitiesList
      key={initialKind ?? "all"}
      initialKind={initialKind}
      api={opportunityBrowseApi}
      alerts={jobAlertsApi}
      canPost={canPost}
    />
  );
}
