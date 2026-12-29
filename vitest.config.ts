import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const exclude = ["**/node_modules/**", "**/.next/**", "**/.expo/**", "**/dist/**"];

export default defineConfig({
  test: {
    projects: [
      {
        test: { name: "shared", include: ["packages/**/*.test.ts"], exclude },
      },
      {
        test: { name: "functions", include: ["supabase/functions/**/*.test.ts"], exclude },
      },
      {
        test: { name: "tools", include: ["tools/**/*.test.ts"], exclude },
      },
      {
        esbuild: { jsx: "automatic" },
        resolve: {
          alias: { "@": fileURLToPath(new URL("./apps/admin/src", import.meta.url)) },
        },
        test: {
          name: "admin",
          include: ["apps/admin/**/*.test.{ts,tsx}"],
          exclude,
          environment: "jsdom",
        },
      },
      {
        esbuild: { jsx: "automatic" },
        resolve: {
          alias: {
            "react-native": "react-native-web",
            "lucide-react-native": "lucide-react",
            "react-native-svg": fileURLToPath(
              new URL("./apps/member/src/test-svg.tsx", import.meta.url),
            ),
          },
        },
        test: {
          name: "member",
          include: ["apps/member/**/*.test.{ts,tsx}"],
          server: { deps: { inline: ["phosphor-react-native"] } },
          setupFiles: ["apps/member/src/test-setup.ts"],
          exclude,
          environment: "jsdom",
        },
      },
    ],
  },
});
