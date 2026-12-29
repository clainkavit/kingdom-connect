import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

/** Unit tests run on react-native-web; this draws react-native-svg's shapes as plain SVG. */
export default function Svg({
  children,
  style,
  testID,
  ...props
}: { children?: ReactNode; style?: unknown; testID?: string } & Record<string, unknown>) {
  const flat = StyleSheet.flatten(style as never) as object | undefined;
  return (
    <svg {...(props as object)} style={flat} data-testid={testID}>
      {children}
    </svg>
  );
}

export function Circle(props: Record<string, unknown>) {
  return <circle {...(props as object)} />;
}

export function G({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) {
  return <g {...(props as object)}>{children}</g>;
}

export function Path(props: Record<string, unknown>) {
  return <path {...(props as object)} />;
}
