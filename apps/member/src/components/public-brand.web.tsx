import { Image, StyleSheet } from "react-native";
import horizontalLogo from "../../assets/brand/logos/kc-logo-horizontal.png";
import reversedLogo from "../../assets/brand/logos/kc-logo-reversed.png";

export function PublicBrand({ label }: { label?: string }) {
  return (
    <div className="kc-public-brand" role={label ? "img" : undefined} aria-label={label}>
      <div className="kc-public-brand-light" aria-hidden="true">
        <Image source={horizontalLogo} resizeMode="contain" style={styles.logo} />
      </div>
      <div className="kc-public-brand-dark" aria-hidden="true">
        <Image source={reversedLogo} resizeMode="contain" style={styles.logo} />
      </div>
    </div>
  );
}

const styles = StyleSheet.create({
  logo: { width: "100%", height: "100%" },
});
