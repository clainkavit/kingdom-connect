import { Link } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { Image } from "react-native";
import textile from "../../assets/brand/welcome-textile.jpg";
import { useLanguage } from "../lib/language";
import type { EntryBack } from "./auth-card";
import type { EntryAppearance } from "./entry-card";
import { WelcomePhoto } from "./landing.web";
import { LanguageSwitch } from "./language-switch";
import { PublicBrand } from "./public-brand.web";
import "./landing.css";
import "./entry-flow.css";

export function EntryCard({
  title,
  subtitle,
  children,
  footer,
  back,
  wide,
  appearance,
  scrollForm,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  back?: EntryBack;
  wide?: boolean;
  appearance?: EntryAppearance;
  scrollForm?: boolean;
}) {
  const { t, platformName } = useLanguage();
  const brandName = platformName || "Kingdom Connect";

  if (appearance) {
    return (
      <div
        className="kc-public kc-entry-flow kc-brand-web"
        data-entry-appearance={appearance}
        data-entry-scroll={scrollForm || undefined}
      >
        <header className="kc-public-header">
          <div className="kc-public-container kc-public-header-inner">
            <Link href="/welcome" aria-label={t.welcomeTitle(brandName)}>
              <PublicBrand />
            </Link>
            <LanguageSwitch pill />
          </div>
        </header>
        <main className="kc-public-container kc-entry-flow-main">
          <div
            className="kc-entry-flow-pane"
            role={scrollForm ? "region" : undefined}
            aria-labelledby={scrollForm ? "kc-account-title" : undefined}
            tabIndex={scrollForm ? 0 : undefined}
          >
            <div className="kc-entry-flow-content">
              {back && appearance !== "code" ? (
                <button type="button" className="kc-entry-flow-back" onClick={back.onPress}>
                  <ChevronLeft size={17} aria-hidden />
                  {back.label}
                </button>
              ) : null}
              <h1 id="kc-account-title">{title}</h1>
              {subtitle ? <p className="kc-entry-flow-description">{subtitle}</p> : null}
              <div className="kc-entry-flow-form">{children}</div>
              {back && appearance === "code" ? (
                <button type="button" className="kc-entry-flow-back" onClick={back.onPress}>
                  {back.label}
                </button>
              ) : null}
              {footer ? <div className="kc-entry-flow-account">{footer}</div> : null}
            </div>
          </div>
          {appearance === "code" ? null : (
            <aside className="kc-entry-flow-aside">
              <div className="kc-entry-flow-image" aria-hidden="true">
                <Image
                  source={textile}
                  resizeMode="cover"
                  style={{ width: "100%", height: "100%" }}
                />
              </div>
              <p>{t.landingPitchBody}</p>
            </aside>
          )}
        </main>
        <footer className="kc-public-container kc-public-footer">
          <span>{brandName}</span>
          <nav aria-label={t.legalTerms}>
            <Link href="/terms">{t.legalTerms}</Link>
            <Link href="/privacy">{t.legalPrivacy}</Link>
          </nav>
        </footer>
      </div>
    );
  }

  return (
    <div className="kc-welcome kc-entry kc-brand-web">
      <header className="kc-welcome-header">
        <Link href="/welcome" aria-label={t.welcomeTitle(brandName)}>
          <PublicBrand />
        </Link>
        <LanguageSwitch pill />
      </header>
      <main className="kc-welcome-main">
        <div
          className="kc-entry-scroll"
          role="region"
          aria-labelledby="kc-entry-title"
          tabIndex={0}
        >
          <div
            className={`kc-entry-copy${wide ? " kc-entry-copy-wide" : ""}${back ? " kc-entry-copy-with-back" : ""}`}
          >
            {back ? (
              <button type="button" className="kc-entry-back-text" onClick={back.onPress}>
                {back.label}
              </button>
            ) : null}
            <div className="kc-entry-heading">
              {back ? (
                <button
                  className="kc-entry-back-icon"
                  type="button"
                  aria-label={back.label}
                  title={back.label}
                  onClick={back.onPress}
                >
                  <ChevronLeft size={22} color="currentColor" aria-hidden />
                </button>
              ) : null}
              <h1 id="kc-entry-title">{title}</h1>
            </div>
            {subtitle ? <p className="kc-welcome-description">{subtitle}</p> : null}
            <div className="kc-entry-form">{children}</div>
            {footer ? <div className="kc-entry-account">{footer}</div> : null}
          </div>
        </div>
        <WelcomePhoto />
      </main>
      <footer className="kc-welcome-footer">
        <Link href="/terms">{t.legalTerms}</Link>
        <Link href="/privacy">{t.legalPrivacy}</Link>
      </footer>
    </div>
  );
}
