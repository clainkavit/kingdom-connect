import { useRouter } from "expo-router";
import { ProfileEditor } from "../../../src/components/profile";
import { ProfileLoader } from "../../../src/components/profile-screen";
import { memberProfileApi } from "../../../src/lib/profile-api";
import { memberCache } from "../../../src/lib/cache";

export default function EditProfileScreen() {
  const router = useRouter();
  return (
    <ProfileLoader api={memberProfileApi} memberId={null}>
      {(profile) => (
        <ProfileEditor
          initial={profile}
          api={memberProfileApi}
          onSaved={() => {
            for (const queryKey of [
              ["home", "profile"],
              ["home", "matches"],
              ["people-you-may-know"],
            ]) {
              void memberCache.invalidateQueries({ queryKey });
            }
            router.replace("/profile");
          }}
        />
      )}
    </ProfileLoader>
  );
}
