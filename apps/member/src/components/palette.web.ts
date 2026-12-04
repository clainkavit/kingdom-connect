import { colors, cssVar, type ColorToken } from "@kingdom-connect/shared";

const palette = Object.fromEntries(
  (Object.keys(colors.light) as ColorToken[]).map((token) => [token, `var(${cssVar(token)})`]),
) as Record<ColorToken, string>;

export function usePalette() {
  return palette;
}
