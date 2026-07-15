import { ArrowRight, Languages, LayoutDashboard, Sparkles } from "lucide-react";
import Link from "next/link";

const features = [
  {
    href: "/translate",
    icon: Languages,
    label: "Menu Translation",
    title: "Localize menu pages dish by dish",
    description: "Turn uploaded menus or pasted items into market-ready translations with pricing, allergens, tone, and localization controls.",
    meta: "Translation workspace"
  },
  {
    href: "/poster",
    icon: Sparkles,
    label: "Poster Studio",
    title: "Generate campaign posters",
    description: "Create social-ready menu posters from dish photos, brand direction, layout format, audience, and visual prompts.",
    meta: "Poster generation workspace"
  }
];

export default function Home() {
  return (
    <main className="app-frame">
      <header className="product-nav">
        <Link className="logo-link" href="/" aria-label="PromoLingo home">
          <img src="/promolingo-logo-header.png" alt="PromoLingo" />
        </Link>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link className="nav-link active" href="/">
            Home
          </Link>
          <Link className="nav-link" href="/translate">
            Translate
          </Link>
          <Link className="nav-link" href="/poster">
            Poster
          </Link>
        </nav>
      </header>

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Restaurant AI production desk</p>
          <h1>Build menu assets as separate, editable workflows.</h1>
          <p className="hero-copy">
            PromoLingo keeps translation and poster generation in their own workspaces, so each output can be tuned, reviewed, enlarged, copied, and downloaded.
          </p>
        </div>
        <div className="dashboard-status" aria-label="Project status">
          <LayoutDashboard size={20} aria-hidden="true" />
          <div>
            <strong>Hackathon MVP</strong>
            <span>2 independent creation workspaces</span>
          </div>
        </div>
      </section>

      <section className="feature-grid" aria-label="Workspaces">
        {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <Link className="feature-card" href={feature.href} key={feature.href}>
              <span className="feature-meta">{feature.meta}</span>
              <div className="feature-icon">
                <Icon size={22} aria-hidden="true" />
              </div>
              <h2>{feature.title}</h2>
              <p>{feature.description}</p>
              <span className="card-link">
                Open workspace
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
