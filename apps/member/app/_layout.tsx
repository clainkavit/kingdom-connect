import "../global.css";
import "../src/components/shell.css";
import "../src/components/sheet.css";
import "../src/components/brand-web.css";
import "../src/components/home.css";
import "../src/components/training.css";
import "../src/components/opportunities.css";
import "../src/components/people.css";
import "../src/components/messages.css";
import "../src/components/growth.css";
import "../src/components/account.css";
import "../src/components/interaction-motion.css";
import { useFonts } from "expo-font";
import { Slot } from "expo-router";
import { Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AuthProvider } from "../src/lib/auth";
import { LanguageProvider } from "../src/lib/language";
import { startMonitoring } from "../src/lib/monitoring";

/** Figtree and Cormorant Garamond cut down to Latin letters and punctuation (assets/fonts, SIL OFL). */
const fonts = {
  Figtree_400Regular: require("../assets/fonts/Figtree_400Regular.ttf"),
  Figtree_500Medium: require("../assets/fonts/Figtree_500Medium.ttf"),
  Figtree_600SemiBold: require("../assets/fonts/Figtree_600SemiBold.ttf"),
  Figtree_700Bold: require("../assets/fonts/Figtree_700Bold.ttf"),
  Figtree_800ExtraBold: require("../assets/fonts/Figtree_800ExtraBold.ttf"),
  CormorantGaramond_600SemiBold: require("../assets/fonts/CormorantGaramond_600SemiBold.ttf"),
};

export default function RootLayout() {
  const [fontsLoaded] = useFonts(fonts);
  useEffect(startMonitoring, []);
  useEffect(() => {
    if (Platform.OS !== "web" || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const root = document.documentElement;
    const syncHeight = () => {
      if (viewport.scale === 1) {
        root.style.setProperty("--kc-visual-height", `${Math.floor(viewport.height)}px`);
      }
    };
    syncHeight();
    viewport.addEventListener("resize", syncHeight);
    return () => {
      viewport.removeEventListener("resize", syncHeight);
      root.style.removeProperty("--kc-visual-height");
    };
  }, []);
  if (!fontsLoaded && Platform.OS !== "web") return null;
  const content = (
    <>
      <StatusBar style="auto" />
      <AuthProvider>
        <LanguageProvider>
          <Slot />
        </LanguageProvider>
      </AuthProvider>
    </>
  );
  return (
    <SafeAreaProvider>
      {Platform.OS === "web" ? (
        <View className="kc-brand-web kc-web-viewport min-h-0 bg-bg">{content}</View>
      ) : (
        <SafeAreaView className="min-h-0 flex-1 bg-bg">{content}</SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
