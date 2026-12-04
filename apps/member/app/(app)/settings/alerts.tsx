import { JobAlertsScreen } from "../../../src/components/job-alerts";
import { jobAlertsApi } from "../../../src/lib/job-alerts";

export default function JobAlertsRoute() {
  return (
    <View className="kc-brand-web kc-account w-full max-w-[800px] self-center">
      <JobAlertsScreen api={jobAlertsApi} />
    </View>
  );
}
import { View } from "react-native";
