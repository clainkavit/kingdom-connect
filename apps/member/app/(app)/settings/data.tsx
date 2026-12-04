import { MyDataScreen } from "../../../src/components/my-data";
import { useAuth } from "../../../src/lib/auth";
import { myDataApi } from "../../../src/lib/my-data";

export default function MyDataPage() {
  const { signOut } = useAuth();
  return (
    <View className="kc-brand-web kc-account w-full max-w-[800px] self-center">
      <MyDataScreen api={myDataApi} onDeleted={() => void signOut()} />
    </View>
  );
}
import { View } from "react-native";
