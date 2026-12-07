import { Image, StyleSheet } from "react-native";
import crown from "../../assets/brand/kc-crown-transparent.png";
import wordmark from "../../assets/brand/kc-purple-wordmark.png";

export function PublicBrand({ label }: { label?: string }) {
  return (
    <div className="kc-public-brand" role={label ? "img" : undefined} aria-label={label}>
      <div className="kc-public-brand-compact" aria-hidden="true">
        <Image source={crown} resizeMode="contain" style={styles.crown} />
      </div>
      <div className="kc-public-brand-wide" aria-hidden="true">
        <Image source={wordmark} resizeMode="contain" style={styles.logo} />
      </div>
    </div>
  );
}

const styles = StyleSheet.create({
  crown: { width: "100%", height: "100%" },
  logo: { width: "100%", height: "100%", borderRadius: 8 },
});
