"use client";

import { ArrowRight, Languages, LayoutDashboard, Sparkles, Twitter } from "lucide-react";
import Link from "next/link";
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

  return (
    <main className="app-frame">
      <header className="product-nav">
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

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">{t.home.eyebrow}</p>
          <h1>{t.home.title}</h1>
          <p className="hero-copy">{t.home.copy}</p>
        </div>
        <div className="dashboard-status" aria-label={t.home.statusLabel}>
          <LayoutDashboard size={20} aria-hidden="true" />
          <div>
            <strong>{t.home.statusTitle}</strong>
            <span>{t.home.statusText}</span>
          </div>
        </div>
      </section>

      <section className="feature-grid" aria-label={t.home.workspacesLabel}>
        {features.map((feature) => {
          const Icon = feature.icon;
          const copy = t.home.features[feature.key];
          return (
            <Link className="feature-card" href={feature.href} key={feature.href}>
              <span className="feature-meta">{copy.meta}</span>
              <div className="feature-icon">
                <Icon size={22} aria-hidden="true" />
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
      </section>
    </main>
  );
}
