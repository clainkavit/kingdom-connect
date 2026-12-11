import { Link } from "expo-router";
import { Pressable, type PressableProps } from "react-native";

type LinkButtonProps = {
  href: string;
  className?: string;
  current?: boolean;
  label?: string;
  onLayout?: PressableProps["onLayout"];
  children: React.ReactNode;
};

export function LinkButton({
  href,
  className,
  current,
  label,
  onLayout,
  children,
}: LinkButtonProps) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      role="link"
      asChild
    >
      <Pressable
        onLayout={onLayout}
        className={`kc-link-press active:opacity-80 ${className ?? ""}`}
      >
        {children}
      </Pressable>
    </Link>
  );
}
