"use client";

import { ArrowRight, Languages, Sparkles, Twitter } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";

const features = [
  {
    href: "/translate",
    icon: Languages,
    key: "translate"
  },
  {
    href: "/poster",
    icon: Sparkles,
    key: "poster"
  },
  {
    href: "/share",
    icon: Twitter,
    key: "share"
  }
] as const;

export default function Home() {
  const { t } = useI18n();
  const heroRef = useRef<HTMLElement | null>(null);
  const [navOverHero, setNavOverHero] = useState(true);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) {
      return;
    }

    const navObserver = new IntersectionObserver(
      ([entry]) => setNavOverHero(entry.isIntersecting),
      { threshold: 0.4 }
    );
    navObserver.observe(hero);

    const cards = Array.from(document.querySelectorAll<HTMLElement>(".feature-card"));
    const reveal = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry, index) => {
          if (entry.isIntersecting) {
            const delay = index * 110;
            window.setTimeout(() => entry.target.classList.add("is-visible"), delay);
            reveal.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18 }
    );
    cards.forEach((card) => reveal.observe(card));

    return () => {
      navObserver.disconnect();
      reveal.disconnect();
    };
  }, []);

  return (
    <main className="app-frame home-page">
      <header className="product-nav" data-nav-theme={navOverHero ? "dark" : "light"}>
        <Link className="logo-link" href="/" aria-label={t.common.promolingoHome}>
          <img src="/promolingo-logo-header.png" alt="PromoLingo" />
        </Link>
        <nav className="nav-links" aria-label={t.common.primaryNavigation}>
          <Link className="nav-link active" href="/">
            {t.common.home}
          </Link>
          <Link className="nav-link" href="/translate">
            {t.common.translate}
          </Link>
          <Link className="nav-link" href="/poster">
            {t.common.poster}
          </Link>
          <Link className="nav-link" href="/share">
            {t.common.share}
          </Link>
        </nav>
      </header>

      <section className="dashboard-hero" ref={heroRef}>
        <div className="hero-inner">
          <p className="eyebrow">{t.home.eyebrow}</p>
          <h1>{t.home.title}</h1>
          <p className="hero-copy">{t.home.copy}</p>
          <div className="hero-actions">
            <a
              className="hero-cta"
              href="#features"
              onClick={(event) => {
                event.preventDefault();
                document
                  .getElementById("features")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {t.home.tryNow}
            </a>
          </div>
        </div>
      </section>

      <section className="feature-section" id="features" aria-label={t.home.workspacesLabel}>
        <h2 className="feature-section-title">{t.home.featuresTitle}</h2>
        <div className="feature-grid">
          {features.map((feature) => {
            const Icon = feature.icon;
            const copy = t.home.features[feature.key];
            return (
              <Link className={`feature-card feature-card-${feature.key}`} href={feature.href} key={feature.href}>
                <div className="feature-icon">
                  <Icon size={24} aria-hidden="true" />
                </div>
                <h2>{copy.title}</h2>
                <p>{copy.description}</p>
                <span className="card-link">
                  {t.home.openWorkspace}
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <footer className="home-footer">
        <p>&copy; {new Date().getFullYear()} PromoLingo. All rights reserved.</p>
      </footer>
    </main>
  );
}
