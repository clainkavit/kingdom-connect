import { Link } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { Image } from "react-native";
import logo from "../../assets/brand/logo.jpg";
import { useLanguage } from "../lib/language";
import type { EntryBack } from "./auth-card";
import { WelcomePhoto } from "./landing.web";
import { LanguageSwitch } from "./language-switch";
import "./landing.css";

export function EntryCard({
  title,
  subtitle,
  children,
  footer,
  back,
  wide,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  back?: EntryBack;
  wide?: boolean;
}) {
  const { t, platformName } = useLanguage();

  return (
    <div className="kc-welcome kc-entry">
      <header className="kc-welcome-header">
        <Link href="/welcome" aria-label={platformName ? t.welcomeTitle(platformName) : t.back}>
          <Image source={logo} aria-hidden style={{ width: 52, height: 48, borderRadius: 12 }} />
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
