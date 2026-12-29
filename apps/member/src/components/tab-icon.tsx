import type { NavIcon as NavIconName } from "@kingdom-connect/shared";
import { BriefcaseIcon } from "phosphor-react-native/src/icons/Briefcase";
import { ChatCircleDotsIcon } from "phosphor-react-native/src/icons/ChatCircleDots";
import { HouseIcon } from "phosphor-react-native/src/icons/House";
import { PlantIcon } from "phosphor-react-native/src/icons/Plant";
import { UsersThreeIcon } from "phosphor-react-native/src/icons/UsersThree";
import type { Icon } from "phosphor-react-native";
import { NavIcon } from "./nav-icon";

const tabIcons: Partial<Record<NavIconName, Icon>> = {
  home: HouseIcon,
  users: UsersThreeIcon,
  briefcase: BriefcaseIcon,
  sprout: PlantIcon,
  "message-square": ChatCircleDotsIcon,
};

/** A phone tab's icon: an outline while the tab is not chosen, the solid twin once it is. */
export function TabIcon({
  name,
  size,
  color,
  filled,
}: {
  name: NavIconName;
  size: number;
  color: string;
  filled: boolean;
}) {
  const Icon = tabIcons[name];
  if (!Icon) return <NavIcon name={name} size={size} color={color} />;
  return (
    <Icon
      size={size}
      color={color}
      weight={filled ? "fill" : "regular"}
      aria-hidden
      testID={`tab-icon-${name}-${filled ? "fill" : "regular"}`}
    />
  );
}
