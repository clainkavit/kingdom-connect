import { DashboardScreen } from "../../src/components/dashboard";
import { LookHome, useLook } from "../../src/components/look";
import { connectionsApi } from "../../src/lib/connections";
import { dashboardApi } from "../../src/lib/dashboard";
import { dashboardWidgetsApi } from "../../src/lib/dashboard-widgets";
import { loadMyActivity } from "../../src/lib/my-activity";
import { memberNewsApi } from "../../src/lib/news";
import { peopleYouMayKnowApi } from "../../src/lib/people-you-may-know";
import { scanApi } from "../../src/lib/scan";
import { opportunitiesApi } from "../../src/lib/opportunities";
import { memberResponsesApi } from "../../src/lib/responses-api";
import { verifyProgress } from "@kingdom-connect/shared";
import { accessToken, loadDraft } from "../../src/lib/registration";
import { registrationClient } from "../../src/lib/supabase";
import { memberProfileApi } from "../../src/lib/profile-api";

const applicationStatus = async () => registrationClient.status(await accessToken());
const stepsDone = async () => verifyProgress((await loadDraft()).data);

export default function DashboardPage() {
  const { looking } = useLook();
  if (looking)
    return (
      <LookHome widgets={dashboardWidgetsApi} status={applicationStatus} progress={stepsDone} />
    );
  return (
    <DashboardScreen
      api={dashboardApi}
      connections={connectionsApi}
      widgets={dashboardWidgetsApi}
      news={memberNewsApi}
      people={peopleYouMayKnowApi}
      profile={memberProfileApi}
      scan={scanApi}
      activity={loadMyActivity}
      poster={{ posts: opportunitiesApi.mine, responses: memberResponsesApi }}
    />
  );
}
