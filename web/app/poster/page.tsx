"use client";

import {
  ArrowLeft,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquare,
  Palette,
  Send,
  Sparkles,
  Upload
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useState } from "react";
import { Translation, useI18n } from "../i18n";

type PosterResult = {
  id: string;
  title: string;
  format: string;
  style: string;
  headline: string;
  subcopy: string;
  prompt: string;
  imageUrl: string;
  palette: string;
};

type ChatMessage = {
  id: string;
  role: "user";
  text: string;
};

const sampleImages = [
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1551218808-94e220e084d2?auto=format&fit=crop&w=900&q=80"
];

const posterFormats = ["Square social post", "Story poster", "A4 menu insert", "Delivery banner"];
const posterStyles = ["Clean editorial", "Bold launch", "Warm neighborhood", "Premium dining", "Festival menu"];
const audienceOptions = ["Local diners", "Tourists", "Office lunch crowd", "Family dinner", "Delivery customers"];
const paletteOptions = ["Brand blue and cyan", "Charcoal and gold", "Fresh green and white", "Tomato red and cream"];

const starterPosters: PosterResult[] = [
  {
    id: "p1",
    title: "Signature Dish Poster",
    format: "Square social post",
    style: "Clean editorial",
    headline: "Charcoal Chicken Rice",
    subcopy: "Smoky, tender, and ready for lunch service.",
    prompt: "Close-up food hero, clean typography, visible sauce gloss, balanced white space.",
    imageUrl: sampleImages[0],
    palette: "Brand blue and cyan"
  },
  {
    id: "p2",
    title: "Weekend Set Menu",
    format: "Story poster",
    style: "Warm neighborhood",
    headline: "Weekend Table Set",
    subcopy: "A polished poster for dine-in dinner traffic.",
    prompt: "Warm lighting, inviting table scene, clear offer block, social story composition.",
    imageUrl: sampleImages[1],
    palette: "Charcoal and gold"
  },
  {
    id: "p3",
    title: "Delivery Banner",
    format: "Delivery banner",
    style: "Bold launch",
    headline: "New Lunch Combo",
    subcopy: "Fast to scan, appetizing, and platform-ready.",
    prompt: "Top-down dish layout, clean background, strong product visibility, compact text.",
    imageUrl: sampleImages[2],
    palette: "Brand blue and cyan"
  }
];

export default function PosterPage() {
  const { t } = useI18n();
  const [restaurantName, setRestaurantName] = useState("Lotus Table");
  const [format, setFormat] = useState(posterFormats[0]);
  const [style, setStyle] = useState(posterStyles[0]);
  const [audience, setAudience] = useState(audienceOptions[0]);
  const [palette, setPalette] = useState(paletteOptions[0]);
  const [language, setLanguage] = useState("English");
  const [headline, setHeadline] = useState("Charcoal Chicken Rice");
  const [offer, setOffer] = useState("Weekend lunch special");
  const [prompt, setPrompt] = useState("Create a refined restaurant poster with clear dish photography, concise text hierarchy, and enough empty space for a QR code.");
  const [uploadedFile, setUploadedFile] = useState("");
  const [results, setResults] = useState<PosterResult[]>([]);
  const [selectedResult, setSelectedResult] = useState<PosterResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      setUploadedFile(file.name);
    }
    event.target.value = "";
  }

  async function generatePosters() {
    setIsGenerating(true);
    await new Promise((resolve) => window.setTimeout(resolve, 700));
    setResults(
      starterPosters.map((poster, index) => ({
        ...poster,
        format: index === 0 ? format : poster.format,
        style: index === 0 ? style : poster.style,
        headline: index === 0 ? headline : poster.headline,
        subcopy: index === 0 ? offer : poster.subcopy,
        prompt: `${prompt} Target audience: ${audience}. Output language: ${language}.`,
        palette: index === 0 ? palette : poster.palette
      }))
    );
    setIsGenerating(false);
  }

  function refinePosters() {
    const message = chatInput.trim();
    if (!message || results.length === 0) {
      return;
    }
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", text: message }
    ]);
    setResults((current) =>
      current.map((poster, index) => ({
        ...poster,
        style: index === 0 && message.toLowerCase().includes("bold") ? "Bold launch" : poster.style,
        subcopy: message.toLowerCase().includes("short") ? poster.subcopy.split(",")[0] : poster.subcopy,
        prompt: `${poster.prompt} Refinement: ${message}`
      }))
    );
    setChatInput("");
  }

  async function copyText(text: string, id: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(""), 1400);
  }

  return (
    <main className="app-frame workspace-page">
      <WorkspaceHeader active="poster" />

      <section className="workspace-heading">
        <Link className="back-link" href="/">
          <ArrowLeft size={16} aria-hidden="true" />
          {t.poster.backHome}
        </Link>
        <div>
          <p className="eyebrow">{t.poster.eyebrow}</p>
          <h1>{t.poster.title}</h1>
        </div>
        <button className="primary-button" type="button" onClick={generatePosters} disabled={isGenerating}>
          {isGenerating ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
          {isGenerating ? t.poster.generating : t.poster.generate}
        </button>
      </section>

      <section className="tool-layout poster-tool-layout">
        <aside className="parameter-stack" aria-label={t.poster.ariaParameters}>
          <details className="parameter-panel" open>
            <summary>
              <span>
                <ImagePlus size={16} aria-hidden="true" />
                {t.poster.campaignInput}
              </span>
            </summary>
            <label>
              {t.poster.restaurantName}
              <input value={restaurantName} onChange={(event) => setRestaurantName(event.target.value)} />
            </label>
            <label>
              {t.poster.posterHeadline}
              <input value={headline} onChange={(event) => setHeadline(event.target.value)} />
            </label>
            <label>
              {t.poster.offer}
              <input value={offer} onChange={(event) => setOffer(event.target.value)} />
            </label>
            <label className="upload-inline">
              <Upload size={16} aria-hidden="true" />
              <span>{uploadedFile || t.poster.uploadImage}</span>
              <input type="file" accept="image/*" onChange={handleUpload} />
            </label>
          </details>

          <details className="parameter-panel" open>
            <summary>
              <span>
                <Palette size={16} aria-hidden="true" />
                {t.poster.visualControls}
              </span>
            </summary>
            <div className="field-grid two">
              <label>
                {t.poster.format}
                <select value={format} onChange={(event) => setFormat(event.target.value)}>
                  {posterFormats.map((option) => (
                    <option value={option} key={option}>{t.poster.options.formats[option as keyof typeof t.poster.options.formats]}</option>
                  ))}
                </select>
              </label>
              <label>
                {t.poster.style}
                <select value={style} onChange={(event) => setStyle(event.target.value)}>
                  {posterStyles.map((option) => (
                    <option value={option} key={option}>{t.poster.options.styles[option as keyof typeof t.poster.options.styles]}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t.poster.audience}
              <select value={audience} onChange={(event) => setAudience(event.target.value)}>
                {audienceOptions.map((option) => (
                  <option value={option} key={option}>{t.poster.options.audiences[option as keyof typeof t.poster.options.audiences]}</option>
                ))}
              </select>
            </label>
            <label>
              {t.poster.palette}
              <select value={palette} onChange={(event) => setPalette(event.target.value)}>
                {paletteOptions.map((option) => (
                  <option value={option} key={option}>{t.poster.options.palettes[option as keyof typeof t.poster.options.palettes]}</option>
                ))}
              </select>
            </label>
            <label>
              {t.poster.outputLanguage}
              <input value={language} onChange={(event) => setLanguage(event.target.value)} />
            </label>
          </details>

          <details className="parameter-panel" open>
            <summary>
              <span>
                <MessageSquare size={16} aria-hidden="true" />
                {t.poster.creativeBrief}
              </span>
            </summary>
            <label>
              {t.poster.creativeDirection}
              <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={6} />
            </label>
          </details>
        </aside>

        <PosterChatPanel
          messages={messages}
          value={chatInput}
          onChange={setChatInput}
          onSend={refinePosters}
          disabled={!results.length}
          results={results}
          copiedId={copiedId}
          onCopy={copyText}
          onOpen={setSelectedResult}
          t={t}
        />
      </section>

      {selectedResult ? (
        <ResultModal title={selectedResult.title} onClose={() => setSelectedResult(null)}>
          <PosterPreview poster={selectedResult} large />
          <div className="modal-copy">
            <div className="button-row">
              <button className="primary-button" type="button" onClick={() => copyText(selectedResult.imageUrl, selectedResult.id)}>
                <Copy size={15} aria-hidden="true" />
                {copiedId === selectedResult.id ? t.common.copied : t.common.copy}
              </button>
              <a className="ghost-button" href={selectedResult.imageUrl} download={`${selectedResult.id}.jpg`}>
                <Download size={15} aria-hidden="true" />
                {t.common.download}
              </a>
            </div>
          </div>
        </ResultModal>
      ) : null}
    </main>
  );
}

function WorkspaceHeader({ active }: { active: "translate" | "poster" }) {
  const { t } = useI18n();

  return (
    <header className="product-nav">
      <Link className="logo-link" href="/" aria-label={t.common.promolingoHome}>
        <img src="/promolingo-logo-header.png" alt="PromoLingo" />
      </Link>
      <nav className="nav-links" aria-label={t.common.primaryNavigation}>
        <Link className="nav-link" href="/">
          {t.common.home}
        </Link>
        <Link className={active === "translate" ? "nav-link active" : "nav-link"} href="/translate">
          {t.common.translate}
        </Link>
        <Link className={active === "poster" ? "nav-link active" : "nav-link"} href="/poster">
          {t.common.poster}
        </Link>
      </nav>
    </header>
  );
}

function PosterPreview({ poster, large = false }: { poster: PosterResult; large?: boolean }) {
  return (
    <div className={large ? "poster-preview large" : "poster-preview"}>
      <img src={poster.imageUrl} alt={poster.title} />
      <div className="poster-overlay">
        <span>{poster.style}</span>
        <h4>{poster.headline}</h4>
        <p>{poster.subcopy}</p>
      </div>
    </div>
  );
}

function PosterChatPanel({
  messages,
  value,
  onChange,
  onSend,
  disabled,
  results,
  copiedId,
  onCopy,
  onOpen,
  t
}: {
  messages: ChatMessage[];
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  results: PosterResult[];
  copiedId: string;
  onCopy: (text: string, id: string) => Promise<void>;
  onOpen: (poster: PosterResult) => void;
  t: Translation;
}) {
  return (
    <section className="poster-chat-panel" aria-label={t.poster.ariaConversation}>
      <div className="poster-chat-thread">
        {messages.map((message) => (
          <div className="conversation-row user" key={message.id}>
            <div className="chat-avatar">U</div>
            <div className="chat-bubble">{message.text}</div>
          </div>
        ))}

        {results.length ? (
          <div className="poster-output-stack">
            {results.map((poster) => (
              <article className="poster-output-message" key={poster.id}>
                <div className="poster-output-marker" aria-hidden="true" />
                <div className="poster-output-card">
                  <button className="poster-output-open" type="button" onClick={() => onOpen(poster)} aria-label={t.poster.openPoster(poster.title)}>
                    <PosterPreview poster={poster} />
                  </button>
                  <div className="poster-output-actions">
                    <button className="ghost-button compact icon-button" type="button" onClick={() => onOpen(poster)} aria-label={t.poster.openPoster(poster.title)}>
                      <Maximize2 size={14} aria-hidden="true" />
                    </button>
                    <button className="ghost-button compact icon-button" type="button" onClick={() => onCopy(poster.imageUrl, poster.id)} aria-label={t.poster.copyPoster(poster.title)}>
                      <Copy size={14} aria-hidden="true" />
                      <span className="sr-only">{copiedId === poster.id ? t.common.copied : t.common.copy}</span>
                    </button>
                    <a className="ghost-button compact icon-button" href={poster.imageUrl} download={`${poster.id}.jpg`} aria-label={t.poster.downloadPoster(poster.title)}>
                      <Download size={14} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyResult icon={<Sparkles size={24} aria-hidden="true" />} title={t.poster.emptyTitle} text={t.poster.emptyText} />
        )}
      </div>
      <div className="poster-chat-compose">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder={t.poster.composerPlaceholder}
          rows={3}
          disabled={disabled}
        />
        <button className="primary-button icon-only" type="button" onClick={onSend} disabled={disabled || !value.trim()}>
          <Send size={17} aria-hidden="true" />
          <span className="sr-only">{t.common.send}</span>
        </button>
      </div>
    </section>
  );
}

function EmptyResult({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="empty-result">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function ResultModal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const { t } = useI18n();

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-panel poster-modal">
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="ghost-button compact" type="button" onClick={onClose}>
            {t.common.close}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
