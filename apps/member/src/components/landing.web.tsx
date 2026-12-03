import { Link } from "expo-router";
import { languages } from "@kingdom-connect/shared";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import Briefcase from "lucide-react-native/icons/briefcase";
import FileText from "lucide-react-native/icons/file-text";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import MapPin from "lucide-react-native/icons/map-pin";
import { Image } from "react-native";
import hands from "../../assets/brand/joined-hands.jpg";
import logo from "../../assets/brand/logo.jpg";
import textile from "../../assets/brand/welcome-textile.jpg";
import { useLanguage } from "../lib/language";
import "./landing.css";

export function WelcomePhoto() {
  return (
    <div className="kc-welcome-photo" aria-hidden="true">
      <Image source={hands} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
    </div>
  );
}

export function Landing() {
  const { language, t, platformName, setLanguage } = useLanguage();
  const brandName = platformName || "Kingdom Connect";
  const examples = [
    { type: t.typeJob, title: t.landingExampleJob, place: "Dar es Salaam", Icon: Briefcase },
    { type: t.typeTender, title: t.landingExampleTender, place: "Dodoma", Icon: FileText },
    {
      type: t.landingScholarshipLabel,
      title: t.landingExampleScholarship,
      place: "Arusha",
      Icon: GraduationCap,
    },
  ];

  return (
    <div className="kc-public">
      <header className="kc-public-header">
        <div className="kc-public-container kc-public-header-inner">
          <div className="kc-public-brand">
            <div className="kc-public-logo" aria-hidden="true">
              <Image source={logo} style={{ width: "100%", height: "100%" }} />
            </div>
            <span>{brandName}</span>
          </div>
          <div className="kc-public-tools">
            <div className="kc-public-languages" role="group" aria-label={t.language}>
              {languages.map(({ code, name }) => (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  aria-label={name}
                  aria-pressed={language === code}
                  onClick={() => setLanguage(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
            <Link href="/login" className="kc-public-login">
              {t.logIn}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <div className="kc-public-hero">
          <div className="kc-public-container kc-public-hero-inner">
            <div className="kc-public-intro">
              <h1>{t.landingPitchTitle}</h1>
              <p>{t.landingPitchBody}</p>
              <Link href="/sign-up" className="kc-public-signup">
                {t.createAccount}
                <ArrowRight size={21} aria-hidden />
              </Link>
            </div>
            <section className="kc-public-examples" aria-labelledby="kc-public-example-title">
              <h2 id="kc-public-example-title">{t.landingExamples}</h2>
              <ul>
                {examples.map(({ type, title, place, Icon }) => (
                  <li key={place}>
                    <span className="kc-public-opportunity-type">
                      <Icon size={17} aria-hidden />
                      {type}
                    </span>
                    <div className="kc-public-opportunity">
                      <strong>{title}</strong>
                      <span>
                        <MapPin size={15} aria-hidden />
                        {place}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        <section className="kc-public-outro">
          <div className="kc-public-container kc-public-outro-inner">
            <h2>{t.landingClosingLine}</h2>
          </div>
          <div className="kc-public-textile" aria-hidden="true">
            <Image source={textile} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          </div>
        </section>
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
