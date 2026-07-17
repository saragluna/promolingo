"use client";

import { Check, Copy, Download, Loader2, Twitter, X } from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { generateCaption, type CaptionResponse } from "../api-client";
import { useI18n } from "../i18n";

const platformOptions = ["X"] as const;
const audienceNoneOption = "None";
const audienceCustomOption = "__custom__";
const audienceOptions = [
  "Local diners",
  "Tourists",
  "Office lunch crowd",
  "Family dinner",
  "Delivery customers",
  audienceNoneOption
];
const X_CHAR_LIMIT = 280;

// Approximate X's weighted character count: CJK / full-width ranges count as 2,
// everything else counts as 1.
function weightedLength(input: string): number {
  let total = 0;
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x1100 && code <= 0x115f) || // Hangul Jamo
      (code >= 0x2e80 && code <= 0x303e) || // CJK radicals & punctuation
      (code >= 0x3041 && code <= 0x33ff) || // Hiragana, Katakana, CJK symbols
      (code >= 0x3400 && code <= 0x4dbf) || // CJK Ext A
      (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified
      (code >= 0xa000 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) || // Hangul syllables
      (code >= 0xf900 && code <= 0xfaff) || // CJK compatibility
      (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) || // full-width forms
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x3fffd); // CJK Ext B+
    total += isWide ? 2 : 1;
  }
  return total;
}

function buildFullText(caption: CaptionResponse): string {
  const tags = caption.hashtags.filter((tag) => tag.trim().length > 0);
  if (!tags.length) {
    return caption.text;
  }
  const rendered = tags.map((tag) => `#${tag}`).join(" ");
  return caption.text ? `${caption.text}\n\n${rendered}` : rendered;
}

function buildIntentUrl(caption: CaptionResponse): string {
  const params = new URLSearchParams();
  params.set("text", caption.text);
  const tags = caption.hashtags
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  if (tags.length) {
    params.set("hashtags", tags.join(","));
  }
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

export default function SharePage() {
  const { t } = useI18n();

  const [platform, setPlatform] = useState<string>(platformOptions[0]);
  const [restaurantName, setRestaurantName] = useState("");
  const [headline, setHeadline] = useState("");
  const [offer, setOffer] = useState("");
  const [audience, setAudience] = useState(audienceOptions[0]);
  const [language, setLanguage] = useState("English");
  const [extraNotes, setExtraNotes] = useState("");

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const [result, setResult] = useState<CaptionResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  const audienceSelectValue = audienceOptions.includes(audience) ? audience : audienceCustomOption;
  const audienceCustomMissing = audienceSelectValue === audienceCustomOption && audience.trim().length === 0;

  const canGenerate = restaurantName.trim().length > 0 || headline.trim().length > 0;

  const fullText = useMemo(() => (result ? buildFullText(result) : ""), [result]);
  const charCount = useMemo(() => weightedLength(fullText), [fullText]);
  const overLimit = charCount > X_CHAR_LIMIT;
  const intentUrl = useMemo(() => (result ? buildIntentUrl(result) : "#"), [result]);

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }
    if (file) {
      setImageFile(file);
      setImageUrl(URL.createObjectURL(file));
    } else {
      setImageFile(null);
      setImageUrl(null);
    }
    event.target.value = "";
  }

  function removeImage() {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }
    setImageFile(null);
    setImageUrl(null);
  }

  async function generate() {
    if (!canGenerate || isGenerating) {
      return;
    }
    setIsGenerating(true);
    setError(null);
    setCopied(false);
    try {
      const audienceValue = audience === audienceNoneOption ? "" : audience.trim();
      const caption = await generateCaption({
        platform,
        restaurantName: restaurantName.trim() || undefined,
        headline: headline.trim() || undefined,
        offer: offer.trim() || undefined,
        language: language.trim() || undefined,
        audience: audienceValue || undefined,
        extraNotes: extraNotes.trim() || undefined
      });
      setResult(caption);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsGenerating(false);
    }
  }

  async function copyCaption() {
    if (!result) {
      return;
    }
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable; ignore silently.
    }
  }

  function downloadImage() {
    if (!imageUrl || !imageFile) {
      return;
    }
    const link = document.createElement("a");
    link.href = imageUrl;
    link.download = imageFile.name || "poster.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <main className="app-frame workspace-page translate-page poster-page">
      <header className="product-nav">
        <Link className="logo-link" href="/" aria-label={t.common.promolingoHome}>
          <img src="/promolingo-logo-header.png" alt="PromoLingo" />
        </Link>
        <nav className="nav-links" aria-label={t.common.primaryNavigation}>
          <Link className="nav-link" href="/">
            {t.common.home}
          </Link>
          <Link className="nav-link" href="/translate">
            {t.common.translate}
          </Link>
          <Link className="nav-link" href="/poster">
            {t.common.poster}
          </Link>
          <Link className="nav-link active" href="/share">
            {t.common.share}
          </Link>
        </nav>
      </header>

      <section className="tool-layout translate-tool-layout">
        <aside className="translation-sidebar" aria-label={t.share.ariaParameters}>
          <div className="translation-sidebar-body">
            <div className="sidebar-section-heading">
              <div className="sidebar-title-row">
                <h2>{t.share.setupTitle}</h2>
              </div>
              <p>{t.share.setupDescription}</p>
            </div>

            <label className="parameter-field">
              <span className="field-title">{t.share.platform}</span>
              <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
                {platformOptions.map((option) => (
                  <option value={option} key={option}>
                    {t.share.options.platforms[option] ?? option}
                  </option>
                ))}
              </select>
              <span className="field-helper">{t.share.platformHelp}</span>
            </label>

            <div className="parameter-field">
              <span className="field-title">{t.share.uploadImage}</span>
              <div className={imageFile ? "upload-control has-uploaded-file" : "upload-control"}>
                <button
                  className="upload-inline upload-button upload-add-button"
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                >
                  <span>{t.share.uploadImage}</span>
                </button>
                <input
                  className="file-upload-input"
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUpload}
                />
                {imageFile ? (
                  <div className="uploaded-image-list">
                    <div className="uploaded-image-chip">
                      <span title={imageFile.name}>{imageFile.name}</span>
                      <button
                        className="uploaded-image-remove"
                        type="button"
                        aria-label={`${t.share.removeUploadedImage}: ${imageFile.name}`}
                        onClick={removeImage}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              <p className="field-helper">{t.share.uploadHelp}</p>
            </div>

            <label className="parameter-field">
              <span className="field-title">{t.share.restaurantName}</span>
              <input value={restaurantName} onChange={(event) => setRestaurantName(event.target.value)} />
              <span className="field-helper">{t.share.restaurantNameHelp}</span>
            </label>

            <label className="parameter-field">
              <span className="field-title">{t.share.headline}</span>
              <input value={headline} onChange={(event) => setHeadline(event.target.value)} />
              <span className="field-helper">{t.share.headlineHelp}</span>
            </label>

            <label className="parameter-field">
              <span className="field-title">{t.share.offer}</span>
              <input value={offer} onChange={(event) => setOffer(event.target.value)} />
              <span className="field-helper">{t.share.offerHelp}</span>
            </label>

            <label className="parameter-field">
              <span className="field-title">{t.share.audience}</span>
              <select
                value={audienceSelectValue}
                onChange={(event) => {
                  const next = event.target.value;
                  setAudience(next === audienceCustomOption ? "" : next);
                }}
              >
                {audienceOptions.map((option) => (
                  <option value={option} key={option}>
                    {(t.share.options.audiences as Record<string, string>)[option] ?? option}
                  </option>
                ))}
                <option value={audienceCustomOption}>{t.share.customOption}</option>
              </select>
              {audienceSelectValue === audienceCustomOption ? (
                <input
                  className={audienceCustomMissing ? "is-invalid" : undefined}
                  value={audience}
                  onChange={(event) => setAudience(event.target.value)}
                  placeholder={t.share.customAudiencePlaceholder}
                  aria-invalid={audienceCustomMissing}
                />
              ) : null}
              <span className="field-helper">{t.share.audienceHelp}</span>
            </label>

            <label className="parameter-field">
              <span className="field-title">{t.share.outputLanguage}</span>
              <input value={language} onChange={(event) => setLanguage(event.target.value)} />
              <span className="field-helper">{t.share.outputLanguageHelp}</span>
            </label>

            <label className="parameter-field">
              <span className="field-title">{t.share.extraNotes}</span>
              <textarea value={extraNotes} onChange={(event) => setExtraNotes(event.target.value)} rows={4} />
              <span className="field-helper">{t.share.extraNotesHelp}</span>
            </label>

            {error ? (
              <p className="field-helper field-error" role="alert">
                {t.common.generationFailed}: {error}
              </p>
            ) : null}

            <div className="translation-sidebar-footer">
              <button
                className="primary-button sidebar-generate"
                type="button"
                onClick={generate}
                disabled={isGenerating || !canGenerate}
              >
                {isGenerating ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Twitter size={16} aria-hidden="true" />}
                {isGenerating ? t.share.generating : t.share.generate}
              </button>
            </div>
          </div>
        </aside>

        <section className="conversation-shell" aria-label={t.share.resultTitle}>
          <div className="share-result-area">
            {result ? (
              <div className="share-result-card">
                <div className="share-result-head">
                  <h3>{t.share.resultTitle}</h3>
                  <span className={overLimit ? "share-char-count is-over" : "share-char-count"}>
                    {t.share.charCount(charCount, X_CHAR_LIMIT)}
                  </span>
                </div>

                {imageUrl ? (
                  <div className="share-image-preview">
                    <img src={imageUrl} alt={imageFile?.name ?? ""} />
                  </div>
                ) : null}

                <p className="share-tweet-text">{result.text}</p>

                {result.hashtags.length ? (
                  <div className="tag-row">
                    {result.hashtags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                ) : null}

                {overLimit ? (
                  <p className="field-helper field-error" role="alert">
                    {t.share.overLimit}
                  </p>
                ) : null}

                <p className="field-helper">{t.share.imageHint}</p>

                <div className="share-actions">
                  <button className="ghost-button" type="button" onClick={copyCaption}>
                    {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                    {copied ? t.common.copied : t.share.copyText}
                  </button>
                  {imageUrl ? (
                    <button className="ghost-button" type="button" onClick={downloadImage}>
                      <Download size={16} aria-hidden="true" />
                      {t.share.downloadImage}
                    </button>
                  ) : null}
                  <a className="primary-button" href={intentUrl} target="_blank" rel="noopener noreferrer">
                    <Twitter size={16} aria-hidden="true" />
                    {t.share.openX}
                  </a>
                </div>
              </div>
            ) : (
              <div className="conversation-empty">
                <Twitter size={24} aria-hidden="true" />
                <h3>{t.share.emptyTitle}</h3>
                <p>{t.share.emptyText}</p>
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  );
}
