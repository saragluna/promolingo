"use client";

import {
  Copy,
  Download,
  Image as ImageIcon,
  Languages,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Send,
  X
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useEffect, useRef, useState } from "react";

type ChatMessage = {
  id: string;
  role: "user" | "agent";
  text: string;
};

type GeneratedImage = {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  width: number;
  height: number;
};

type PersistedTranslateState = {
  version: 1;
  targetLanguages: string[];
  customTargetLanguage: string;
  prompt: string;
  uploadedFile: string;
  imageSummaryOpen: boolean;
  generatedImages: GeneratedImage[];
  pinnedImage: GeneratedImage | null;
  sidebarCollapsed: boolean;
  chatInput: string;
  messages: ChatMessage[];
};

const languageOptions = ["English", "Japanese", "Korean", "Spanish", "French", "Arabic", "German", "Italian", "Portuguese", "Thai", "Vietnamese", "Indonesian"];
const customLanguageOption = "Custom language";
const maxTargetLanguages = 10;
const translateSessionQueryParam = "session";
const translateSessionStateVersion = 1;
const translateSessionStoragePrefix = "promolingo:translate-session:";
const translateActiveSessionStorageKey = "promolingo:translate-active-session";
const translateTabSessionStorageKey = "promolingo:translate-tab-session";
const defaultTranslationPrompt = "Make the dish names clear for first-time diners. Keep descriptions concise and avoid overclaiming.";
const starterGeneratedImages: GeneratedImage[] = [
  {
    id: "menu-image-1",
    name: "translated-menu-preview.jpg",
    size: 1640000,
    type: "image/jpeg",
    url: "https://images.unsplash.com/photo-1551218808-94e220e084d2?auto=format&fit=crop&w=900&q=85",
    width: 900,
    height: 1125
  }
];

export default function TranslatePage() {
  const [targetLanguages, setTargetLanguages] = useState<string[]>([languageOptions[0]]);
  const [customTargetLanguage, setCustomTargetLanguage] = useState("");
  const [prompt, setPrompt] = useState(defaultTranslationPrompt);
  const [uploadedFile, setUploadedFile] = useState("");
  const [imageSummaryOpen, setImageSummaryOpen] = useState(true);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [pinnedImage, setPinnedImage] = useState<GeneratedImage | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState("");
  const hasRestoredSessionRef = useRef(false);

  useEffect(() => {
    const nextSessionId = ensureTranslateSessionId();
    setSessionId(nextSessionId);

    const persistedState = readTranslateSessionState(nextSessionId);
    if (persistedState) {
      setTargetLanguages(persistedState.targetLanguages);
      setCustomTargetLanguage(persistedState.customTargetLanguage);
      setPrompt(persistedState.prompt);
      setUploadedFile(persistedState.uploadedFile);
      setImageSummaryOpen(persistedState.imageSummaryOpen);
      setGeneratedImages(persistedState.generatedImages);
      setPinnedImage(persistedState.pinnedImage);
      setSidebarCollapsed(persistedState.sidebarCollapsed);
      setChatInput(persistedState.chatInput);
      setMessages(persistedState.messages);
    }

    hasRestoredSessionRef.current = true;
  }, []);

  useEffect(() => {
    if (!sessionId || !hasRestoredSessionRef.current) {
      return;
    }

    writeTranslateSessionState(sessionId, {
      version: translateSessionStateVersion,
      targetLanguages,
      customTargetLanguage,
      prompt,
      uploadedFile,
      imageSummaryOpen,
      generatedImages,
      pinnedImage,
      sidebarCollapsed,
      chatInput,
      messages
    });
  }, [
    chatInput,
    customTargetLanguage,
    generatedImages,
    imageSummaryOpen,
    messages,
    pinnedImage,
    prompt,
    sessionId,
    sidebarCollapsed,
    targetLanguages,
    uploadedFile
  ]);

  const isCustomLanguageSelected = targetLanguages.includes(customLanguageOption);
  const standardTargetLanguages = targetLanguages.filter((language) => language !== customLanguageOption);
  const customTargetLanguageList = customTargetLanguage
    .split(/[,，]/)
    .map((language) => language.trim())
    .filter(Boolean);
  const resolvedTargetLanguages = standardTargetLanguages.concat(isCustomLanguageSelected ? customTargetLanguageList : []);
  const customTargetLanguageMissing = isCustomLanguageSelected && customTargetLanguageList.length === 0;
  const targetLanguageLimitExceeded = resolvedTargetLanguages.length > maxTargetLanguages;
  const customTargetLanguageInvalid = customTargetLanguageMissing || targetLanguageLimitExceeded;
  const customTargetLanguageError = targetLanguageLimitExceeded
    ? `You selected ${resolvedTargetLanguages.length} target languages. Remove ${resolvedTargetLanguages.length - maxTargetLanguages} to stay within the ${maxTargetLanguages} language limit.`
    : "Enter at least one custom language. Use commas to separate multiple languages.";
  const canGenerateTranslation = resolvedTargetLanguages.length > 0 && !customTargetLanguageMissing && !targetLanguageLimitExceeded;

  function toggleTargetLanguage(language: string) {
    setTargetLanguages((current) => {
      if (current.includes(language)) {
        return current.filter((item) => item !== language);
      }

      if (current.length >= maxTargetLanguages) {
        return current;
      }

      return [...current, language];
    });
  }

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      setUploadedFile(file.name);
    }
    event.target.value = "";
  }

  function removeUploadedImage() {
    setUploadedFile("");
  }

  async function generateTranslation() {
    if (!canGenerateTranslation) {
      return;
    }

    setIsGenerating(true);
    await new Promise((resolve) => window.setTimeout(resolve, 650));
    setGeneratedImages(starterGeneratedImages);
    setPinnedImage(null);
    setImageSummaryOpen(false);
    setIsGenerating(false);
  }

  function refineTranslation() {
    const message = chatInput.trim();
    if (!message || generatedImages.length === 0) {
      return;
    }
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", text: message }
    ]);
    setChatInput("");
  }

  async function copyText(text: string, id: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(""), 1400);
  }

  return (
    <main className={sidebarCollapsed ? "app-frame workspace-page translate-page sidebar-collapsed-page" : "app-frame workspace-page translate-page"}>
      <WorkspaceHeader active="translate" />

      <section className={sidebarCollapsed ? "tool-layout translate-tool-layout sidebar-collapsed" : "tool-layout translate-tool-layout"}>
        <aside className={sidebarCollapsed ? "translation-sidebar is-collapsed" : "translation-sidebar"} aria-label="Translation parameters">
          {sidebarCollapsed ? (
            <button
              className="sidebar-toggle"
              type="button"
              aria-label="Expand parameters"
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((current) => !current)}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <div className="translation-sidebar-body">
                <div className="sidebar-section-heading">
                  <div className="sidebar-title-row">
                    <h2>Translation setup</h2>
                    <button
                      className="sidebar-toggle"
                      type="button"
                      aria-label="Collapse parameters"
                      aria-expanded={!sidebarCollapsed}
                      onClick={() => setSidebarCollapsed((current) => !current)}
                    >
                      <PanelLeftClose size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <p>Upload a source menu and choose where the translated version will be used.</p>
                </div>

                <div className="parameter-field">
                  <span className="field-title">Menu image</span>
                  <div className={uploadedFile ? "upload-control has-uploaded-file" : "upload-control"}>
                    <label className="upload-inline upload-button">
                      <span>{uploadedFile || "Upload image"}</span>
                      <input type="file" accept="image/*" onChange={handleUpload} />
                    </label>
                    {uploadedFile ? (
                      <button className="upload-clear-button" type="button" aria-label="Remove uploaded image" onClick={removeUploadedImage}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <p className="field-helper">Upload a menu photo or screenshot to extract and translate the text.</p>
                </div>

                <div className="parameter-field">
                  <span className="field-title">Target language</span>
                  <div className="language-picker" aria-label="Target languages">
                    {[...languageOptions, customLanguageOption].map((language) => (
                      <button
                        className={targetLanguages.includes(language) ? "language-option is-selected" : "language-option"}
                        type="button"
                        key={language}
                        aria-pressed={targetLanguages.includes(language)}
                        disabled={!targetLanguages.includes(language) && resolvedTargetLanguages.length >= maxTargetLanguages}
                        onClick={() => toggleTargetLanguage(language)}
                      >
                        {language}
                      </button>
                    ))}
                  </div>
                  <span className={targetLanguageLimitExceeded ? "field-helper field-error" : "field-helper"}>
                    Select up to {maxTargetLanguages} languages for the translated menu output. {resolvedTargetLanguages.length} selected.
                  </span>
                </div>

                {isCustomLanguageSelected ? (
                  <label className="parameter-field">
                    <span className="field-title">Custom target language</span>
                    <input
                      className={customTargetLanguageInvalid ? "is-invalid" : undefined}
                      value={customTargetLanguage}
                      onChange={(event) => setCustomTargetLanguage(event.target.value)}
                      placeholder="Enter a language or locale"
                      aria-invalid={customTargetLanguageInvalid}
                    />
                    <span className={customTargetLanguageInvalid ? "field-helper field-error" : "field-helper"}>
                      {customTargetLanguageInvalid
                        ? customTargetLanguageError
                        : "Use this for specific locales, dialects, or markets. Separate multiple languages with commas."}
                    </span>
                  </label>
                ) : null}

                <label className="parameter-field">
                  <span className="field-title">Translation preferences</span>
                  <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={7} />
                  <span className="field-helper">Describe the tone, dish naming style, allergen notes, or preferred description length.</span>
                </label>

                <div className="translation-sidebar-footer">
                  <button className="primary-button sidebar-generate" type="button" onClick={generateTranslation} disabled={isGenerating || !canGenerateTranslation}>
                    {isGenerating ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Languages size={16} aria-hidden="true" />}
                    {isGenerating ? "Generating" : "Generate translation"}
                  </button>
                </div>
            </div>
          )}
        </aside>

        <section
          className={pinnedImage && imageSummaryOpen ? "conversation-shell has-image-summary is-summary-open" : "conversation-shell"}
          aria-label="Translation conversation"
        >
          {pinnedImage ? (
            <button
              className="image-summary-toggle"
              type="button"
              aria-label={imageSummaryOpen ? "Hide image details" : "Show image details"}
              aria-expanded={imageSummaryOpen}
              onClick={() => setImageSummaryOpen((current) => !current)}
            >
              {imageSummaryOpen ? <PanelRightClose size={17} aria-hidden="true" /> : <PanelRightOpen size={17} aria-hidden="true" />}
            </button>
          ) : null}
          <ChatWorkspace
            messages={messages}
            value={chatInput}
            onChange={setChatInput}
            onSend={refineTranslation}
            disabled={!generatedImages.length}
            generatedImages={generatedImages}
            onPinImage={(image) => {
              setPinnedImage(image);
              setImageSummaryOpen(true);
            }}
            copiedId={copiedId}
            onCopy={copyText}
          />
          {pinnedImage && imageSummaryOpen ? <ImageSummaryPanel image={pinnedImage} copiedId={copiedId} onCopy={copyText} /> : null}
        </section>
      </section>
    </main>
  );
}

function WorkspaceHeader({ active }: { active: "translate" | "poster" }) {
  return (
    <header className="product-nav">
      <Link className="logo-link" href="/" aria-label="PromoLingo home">
        <img src="/promolingo-logo-header.png" alt="PromoLingo" />
      </Link>
      <nav className="nav-links" aria-label="Primary navigation">
        <Link className="nav-link" href="/">
          Home
        </Link>
        <Link className={active === "translate" ? "nav-link active" : "nav-link"} href="/translate">
          Translate
        </Link>
        <Link className={active === "poster" ? "nav-link active" : "nav-link"} href="/poster">
          Poster
        </Link>
      </nav>
    </header>
  );
}

function ChatWorkspace({
  messages,
  value,
  onChange,
  onSend,
  disabled,
  generatedImages,
  onPinImage,
  copiedId,
  onCopy
}: {
  messages: ChatMessage[];
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  generatedImages: GeneratedImage[];
  onPinImage: (image: GeneratedImage) => void;
  copiedId: string;
  onCopy: (text: string, id: string) => Promise<void>;
}) {
  const outputRefs = useRef<Record<string, HTMLElement | null>>({});

  function jumpToOutput(id: string) {
    outputRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className="conversation-panel">
      {generatedImages.length ? <OutputNavigator outputs={generatedImages} onJump={jumpToOutput} /> : null}
      <div className="conversation-thread">
        {generatedImages.length ? (
          <div className="generated-image-stack">
            {generatedImages.map((image) => (
              <article
                className="generated-image-message"
                id={`output-${image.id}`}
                key={image.id}
                ref={(node) => {
                  outputRefs.current[image.id] = node;
                }}
              >
                <div className="generated-image-card">
                  <button className="generated-image-open" type="button" onClick={() => onPinImage(image)} aria-label={`Pin ${image.name}`}>
                    <img src={image.url} alt="" />
                  </button>
                  <div className="generated-image-actions">
                    <button className="ghost-button compact icon-button" type="button" onClick={() => onCopy(image.url, image.id)} aria-label={`Copy ${image.name}`}>
                      <Copy size={14} aria-hidden="true" />
                      <span className="sr-only">{copiedId === image.id ? "Copied" : "Copy"}</span>
                    </button>
                    <a className="ghost-button compact icon-button" href={image.url} download={image.name} aria-label={`Download ${image.name}`}>
                      <Download size={14} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}

        {messages.map((message) => (
          <div className={`conversation-row ${message.role}`} key={message.id}>
            <div className="chat-avatar">{message.role === "user" ? "U" : "P"}</div>
            <div className="chat-bubble">{message.text}</div>
          </div>
        ))}

        {!generatedImages.length ? (
          <div className="conversation-empty">
            <Languages size={24} aria-hidden="true" />
            <h3>No image generated yet</h3>
            <p>Upload a menu image, choose the target language, add your preferences, then generate a preview.</p>
          </div>
        ) : null}
      </div>

      <div className="conversation-composer">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder={disabled ? "Generate a translation first, then ask for changes..." : "Ask for a shorter, more premium, or more literal version..."}
          rows={3}
          disabled={disabled}
        />
        <button className="primary-button icon-only" type="button" onClick={onSend} disabled={disabled || !value.trim()}>
          <Send size={17} aria-hidden="true" />
          <span className="sr-only">Send</span>
        </button>
      </div>
    </div>
  );
}

function OutputNavigator({ outputs, onJump }: { outputs: GeneratedImage[]; onJump: (id: string) => void }) {
  return (
    <nav className="output-navigator" aria-label="Generated output navigation">
      <div className="output-navigator-track">
        {outputs.map((output, index) => (
          <button
            className="output-navigator-item"
            type="button"
            key={output.id}
            style={{ aspectRatio: `${output.width} / ${output.height}` }}
            onClick={() => onJump(output.id)}
            aria-label={`Go to output ${index + 1}`}
          >
            <img src={output.url} alt="" />
          </button>
        ))}
      </div>
    </nav>
  );
}

function ImageSummaryPanel({ image, copiedId, onCopy }: { image: GeneratedImage; copiedId: string; onCopy: (text: string, id: string) => Promise<void> }) {
  const details = formatImageDetails(image);

  return (
    <aside className="image-summary-panel" aria-label="Selected image details">
      <div className="image-summary-header">
        <div>
          <p className="eyebrow">Pinned image</p>
          <h2>Image details</h2>
        </div>
        <ImageIcon size={18} aria-hidden="true" />
      </div>

      <div className="image-detail-list">
        <DetailRow label="File name" value={image.name} />
        <DetailRow label="File size" value={formatBytes(image.size)} />
        <DetailRow label="Type" value={image.type} />
        <DetailRow label="Resolution" value={`${image.width} x ${image.height}px`} />
        <DetailRow label="Width" value={`${image.width}px`} />
        <DetailRow label="Height" value={`${image.height}px`} />
      </div>

      <div className="image-summary-actions">
        <button className="ghost-button compact" type="button" onClick={() => onCopy(details, "image-details")}>
          <Copy size={14} aria-hidden="true" />
          {copiedId === "image-details" ? "Copied" : "Copy"}
        </button>
        <a className="ghost-button compact" href={image.url} download={image.name}>
          <Download size={14} aria-hidden="true" />
          Download
        </a>
      </div>
    </aside>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="image-detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatImageDetails(image: GeneratedImage) {
  return `File name: ${image.name}
File size: ${formatBytes(image.size)}
Type: ${image.type}
Resolution: ${image.width} x ${image.height}px
Width: ${image.width}px
Height: ${image.height}px`;
}

function formatBytes(bytes: number) {
  if (bytes === 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** unitIndex;
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function ensureTranslateSessionId() {
  const url = new URL(window.location.href);
  const existingSessionId = url.searchParams.get(translateSessionQueryParam);

  if (existingSessionId) {
    writeActiveTranslateSessionId(existingSessionId);
    return existingSessionId;
  }

  const nextSessionId = readActiveTranslateSessionId() ?? createTranslateSessionId();
  url.searchParams.set(translateSessionQueryParam, nextSessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  writeActiveTranslateSessionId(nextSessionId);
  return nextSessionId;
}

function createTranslateSessionId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function getTranslateSessionStorageKey(sessionId: string) {
  return `${translateSessionStoragePrefix}${sessionId}`;
}

function readActiveTranslateSessionId() {
  return readStoredTranslateSessionId(window.sessionStorage, translateTabSessionStorageKey) ?? readStoredTranslateSessionId(window.localStorage, translateActiveSessionStorageKey);
}

function readStoredTranslateSessionId(storage: Storage, key: string) {
  try {
    const sessionId = storage.getItem(key);
    return sessionId || null;
  } catch {
    return null;
  }
}

function writeActiveTranslateSessionId(sessionId: string) {
  try {
    window.sessionStorage.setItem(translateTabSessionStorageKey, sessionId);
  } catch {
    // Session routing can still fall back to the URL when storage is unavailable.
  }

  try {
    window.localStorage.setItem(translateActiveSessionStorageKey, sessionId);
  } catch {
    // A full or unavailable localStorage should not break the workspace.
  }
}

function readTranslateSessionState(sessionId: string) {
  try {
    const rawState = window.localStorage.getItem(getTranslateSessionStorageKey(sessionId));

    if (!rawState) {
      return null;
    }

    return normalizeTranslateSessionState(JSON.parse(rawState));
  } catch {
    return null;
  }
}

function writeTranslateSessionState(sessionId: string, state: PersistedTranslateState) {
  try {
    writeActiveTranslateSessionId(sessionId);
    window.localStorage.setItem(getTranslateSessionStorageKey(sessionId), JSON.stringify(state));
  } catch {
    // A full or unavailable localStorage should not break the workspace.
  }
}

function normalizeTranslateSessionState(value: unknown): PersistedTranslateState | null {
  if (!isRecord(value) || value.version !== translateSessionStateVersion) {
    return null;
  }

  return {
    version: translateSessionStateVersion,
    targetLanguages: readStringArray(value.targetLanguages, [languageOptions[0]]),
    customTargetLanguage: readString(value.customTargetLanguage, ""),
    prompt: readString(value.prompt, defaultTranslationPrompt),
    uploadedFile: readString(value.uploadedFile, ""),
    imageSummaryOpen: readBoolean(value.imageSummaryOpen, true),
    generatedImages: readGeneratedImages(value.generatedImages),
    pinnedImage: readGeneratedImage(value.pinnedImage),
    sidebarCollapsed: readBoolean(value.sidebarCollapsed, false),
    chatInput: readString(value.chatInput, ""),
    messages: readChatMessages(value.messages)
  };
}

function readString(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function readStringArray(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return value.filter((item): item is string => typeof item === "string");
}

function readChatMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): ChatMessage[] => {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.text !== "string") {
      return [];
    }

    if (item.role !== "user" && item.role !== "agent") {
      return [];
    }

    return [{ id: item.id, role: item.role, text: item.text }];
  });
}

function readGeneratedImages(value: unknown): GeneratedImage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): GeneratedImage[] => {
    const image = readGeneratedImage(item);
    return image ? [image] : [];
  });
}

function readGeneratedImage(value: unknown): GeneratedImage | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.size !== "number" ||
    typeof value.type !== "string" ||
    typeof value.url !== "string" ||
    typeof value.width !== "number" ||
    typeof value.height !== "number"
  ) {
    return null;
  }

  return {
    id: value.id,
    name: value.name,
    size: value.size,
    type: value.type,
    url: value.url,
    width: value.width,
    height: value.height
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
