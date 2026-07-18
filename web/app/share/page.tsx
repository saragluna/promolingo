"use client";

import {
  Archive,
  Check,
  Copy,
  Download,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  SquarePen,
  Twitter,
  X
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { generateCaption, type CaptionResponse } from "../api-client";
import { Translation, translations, useI18n } from "../i18n";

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
const defaultShareLanguage = "English";

const shareSessionQueryParam = "session";
const shareSessionStateVersion = 1;
const shareSessionStoragePrefix = "promolingo:share-session:";
const shareSessionIndexStorageKey = "promolingo:share-session-index";
const shareActiveSessionStorageKey = "promolingo:share-active-session";
const shareTabSessionStorageKey = "promolingo:share-tab-session";
const sessionNameMaxLength = 42;
const defaultSharePrompts = Object.values(translations).map((translation) => translation.share.defaults.initialPrompt);
const defaultShareRestaurantNames = Object.values(translations).map((translation) => translation.share.defaults.restaurantName);
const defaultShareHeadlines = Object.values(translations).map((translation) => translation.share.defaults.headline);

type ShareSessionSummary = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

type PersistedShareSessionIndex = {
  version: 1;
  sessions: ShareSessionSummary[];
};

type ShareChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "agent"; caption: CaptionResponse }
  | { id: string; role: "agent"; text: string };

type PersistedShareState = {
  version: 1;
  platform: string;
  restaurantName: string;
  headline: string;
  audience: string;
  language: string;
  extraNotes: string;
  chatInput: string;
  messages: ShareChatMessage[];
  sidebarCollapsed: boolean;
};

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
  const [restaurantName, setRestaurantName] = useState(() => t.share.defaults.restaurantName);
  const [headline, setHeadline] = useState(() => t.share.defaults.headline);
  const [audience, setAudience] = useState(audienceOptions[0]);
  const [language, setLanguage] = useState(defaultShareLanguage);
  const [extraNotes, setExtraNotes] = useState(() => t.share.defaults.initialPrompt);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const [messages, setMessages] = useState<ShareChatMessage[]>([]);
  const [chatInput, setChatInput] = useState(() => t.share.defaults.initialPrompt);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [sessionId, setSessionId] = useState("");
  const [sessionSummaries, setSessionSummaries] = useState<ShareSessionSummary[]>([]);
  const [sessionsExpanded, setSessionsExpanded] = useState(false);
  const [relativeTimeNow, setRelativeTimeNow] = useState(() => Date.now());
  const sessionBarRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const hasRestoredSessionRef = useRef(false);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  useEffect(() => {
    const nextSessionId = ensureShareSessionId();
    const persistedState = readShareSessionState(nextSessionId, t);
    const initialState = persistedState ?? getDefaultShareSessionState(t);
    applyShareSessionState(initialState);

    const sessionName = buildShareSessionName(initialState.restaurantName, initialState.headline, t);
    const now = Date.now();
    const nextSessionSummaries = ensureShareSessionSummary(readShareSessionIndex(), {
      id: nextSessionId,
      name: sessionName,
      createdAt: now,
      updatedAt: now
    });

    setSessionSummaries(nextSessionSummaries);
    writeShareSessionIndex(nextSessionSummaries);
    setSessionId(nextSessionId);
    hasRestoredSessionRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId || !hasRestoredSessionRef.current) {
      return;
    }

    const nextState = {
      version: shareSessionStateVersion,
      platform,
      restaurantName,
      headline,
      audience,
      language,
      extraNotes,
      chatInput,
      messages,
      sidebarCollapsed
    } satisfies PersistedShareState;

    const sessionName = buildShareSessionName(restaurantName, headline, t);
    writeShareSessionState(sessionId, nextState);
    setSessionSummaries((current) => {
      const currentSession = current.find((session) => session.id === sessionId);
      const nextSessionSummaries = upsertShareSessionSummary(current, {
        id: sessionId,
        name: sessionName,
        createdAt: currentSession?.createdAt ?? Date.now(),
        updatedAt: Date.now()
      });

      writeShareSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
    });
  }, [
    audience,
    chatInput,
    extraNotes,
    headline,
    language,
    messages,
    platform,
    restaurantName,
    sessionId,
    sidebarCollapsed,
    t
  ]);

  useEffect(() => {
    const thread = threadRef.current;

    if (!thread || !messages.length) {
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      thread.scrollTo({ top: thread.scrollHeight, behavior: "smooth" });
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [messages.length]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setRelativeTimeNow(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  useEffect(() => {
    if (!hasRestoredSessionRef.current) {
      return;
    }

    setSessionSummaries((current) => {
      const nextSessionSummaries = current.map((session) => {
        const state = readShareSessionState(session.id, t);

        if (!state) {
          return session;
        }

        return {
          ...session,
          name: buildShareSessionName(state.restaurantName, state.headline, t)
        };
      });

      writeShareSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
    });
  }, [t]);

  useEffect(() => {
    setRestaurantName((current) => {
      return !current.trim() || isShareDefaultRestaurantName(current) ? t.share.defaults.restaurantName : current;
    });
    setHeadline((current) => {
      return !current.trim() || isShareDefaultHeadline(current) ? t.share.defaults.headline : current;
    });
    setExtraNotes((current) => {
      if (messages.length) {
        return current;
      }

      return !current.trim() || isShareDefaultPrompt(current) ? t.share.defaults.initialPrompt : current;
    });
    setChatInput((current) => {
      if (messages.length) {
        return current;
      }

      return !current.trim() || isShareDefaultPrompt(current) ? t.share.defaults.initialPrompt : current;
    });
  }, [
    messages.length,
    t.share.defaults.headline,
    t.share.defaults.initialPrompt,
    t.share.defaults.restaurantName
  ]);

  useEffect(() => {
    if (!sessionsExpanded) {
      return;
    }

    function closeSessionsOnOutsideClick(event: PointerEvent) {
      const target = event.target;

      if (!(target instanceof Node) || sessionBarRef.current?.contains(target)) {
        return;
      }

      setSessionsExpanded(false);
    }

    document.addEventListener("pointerdown", closeSessionsOnOutsideClick);

    return () => {
      document.removeEventListener("pointerdown", closeSessionsOnOutsideClick);
    };
  }, [sessionsExpanded]);

  const currentSessionSummary = sessionSummaries.find((session) => session.id === sessionId);
  const currentSessionName = currentSessionSummary?.name ?? buildShareSessionName(restaurantName, headline, t);

  const audienceSelectValue = audienceOptions.includes(audience) ? audience : audienceCustomOption;
  const audienceCustomMissing = audienceSelectValue === audienceCustomOption && audience.trim().length === 0;

  const canGenerate = restaurantName.trim().length > 0 || headline.trim().length > 0;

  let latestAgentCaption: CaptionResponse | null = null;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "agent" && "caption" in message) {
      latestAgentCaption = message.caption;
      break;
    }
  }
  const hasCaption = latestAgentCaption !== null;

  function applyShareSessionState(state: PersistedShareState) {
    setPlatform(state.platform);
    setRestaurantName(state.restaurantName);
    setHeadline(state.headline);
    setAudience(state.audience);
    setLanguage(state.language);
    setExtraNotes(state.extraNotes);
    setMessages(state.messages);
    setChatInput(getInitialShareChatInput(state, t));
    setSidebarCollapsed(state.sidebarCollapsed);
    setCopiedId("");
    setImageFile(null);
    setImageUrl(null);
  }

  function createNewSession() {
    const nextSessionId = createShareSessionId();
    const nextState = getDefaultShareSessionState(t);
    const now = Date.now();
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildShareSessionName(nextState.restaurantName, nextState.headline, t),
      createdAt: now,
      updatedAt: now
    };
    const nextSessionSummaries = upsertShareSessionSummary(sessionSummaries, nextSessionSummary);

    applyShareSessionState(nextState);
    setSessionSummaries(nextSessionSummaries);
    writeShareSessionIndex(nextSessionSummaries);
    writeShareSessionState(nextSessionId, nextState);
    writeActiveShareSessionId(nextSessionId);
    replaceShareSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function switchSession(nextSessionId: string) {
    if (!nextSessionId || nextSessionId === sessionId) {
      return;
    }

    const persistedState = readShareSessionState(nextSessionId, t) ?? getDefaultShareSessionState(t);
    applyShareSessionState(persistedState);
    writeActiveShareSessionId(nextSessionId);
    replaceShareSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function archiveSession(archivedSessionId: string) {
    const nextSessionSummaries = sessionSummaries.filter((session) => session.id !== archivedSessionId);
    writeShareSessionIndex(nextSessionSummaries);

    if (archivedSessionId !== sessionId) {
      setSessionSummaries(nextSessionSummaries);
      return;
    }

    const fallbackSession = nextSessionSummaries[0];

    if (fallbackSession) {
      setSessionSummaries(nextSessionSummaries);
      switchSession(fallbackSession.id);
      return;
    }

    const nextSessionId = createShareSessionId();
    const nextState = getDefaultShareSessionState(t);
    const now = Date.now();
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildShareSessionName(nextState.restaurantName, nextState.headline, t),
      createdAt: now,
      updatedAt: now
    };

    applyShareSessionState(nextState);
    setSessionSummaries([nextSessionSummary]);
    writeShareSessionIndex([nextSessionSummary]);
    writeShareSessionState(nextSessionId, nextState);
    writeActiveShareSessionId(nextSessionId);
    replaceShareSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
  }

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
    const message = chatInput.trim();
    if (!canGenerate || !message || isGenerating) {
      return;
    }
    setMessages((current) => [...current, { id: createShareSessionId(), role: "user", text: message }]);
    setExtraNotes(message);
    setChatInput("");
    setIsGenerating(true);
    setCopiedId("");
    try {
      const audienceValue = audience === audienceNoneOption ? "" : audience.trim();
      const caption = await generateCaption({
        platform,
        restaurantName: restaurantName.trim() || undefined,
        headline: headline.trim() || undefined,
        language: language.trim() || undefined,
        audience: audienceValue || undefined,
        extraNotes: message || undefined
      });
      setMessages((current) => [...current, { id: createShareSessionId(), role: "agent", caption }]);
    } catch {
      setMessages((current) => [...current, { id: createShareSessionId(), role: "agent", text: t.common.generationFailed }]);
    } finally {
      setIsGenerating(false);
    }
  }

  async function sendRefinement() {
    const message = chatInput.trim();
    if (!message || !latestAgentCaption || isGenerating) {
      return;
    }

    const previousCaption = buildFullText(latestAgentCaption);
    setMessages((current) => [...current, { id: createShareSessionId(), role: "user", text: message }]);
    setChatInput("");
    setIsGenerating(true);
    try {
      const audienceValue = audience === audienceNoneOption ? "" : audience.trim();
      const caption = await generateCaption({
        platform,
        restaurantName: restaurantName.trim() || undefined,
        headline: headline.trim() || undefined,
        language: language.trim() || undefined,
        audience: audienceValue || undefined,
        extraNotes: extraNotes.trim() || undefined,
        previousCaption,
        refinement: message
      });
      setMessages((current) => [...current, { id: createShareSessionId(), role: "agent", caption }]);
    } catch {
      setMessages((current) => [...current, { id: createShareSessionId(), role: "agent", text: t.common.generationFailed }]);
    } finally {
      setIsGenerating(false);
    }
  }

  async function copyCaption(caption: CaptionResponse, id: string) {
    try {
      await navigator.clipboard.writeText(buildFullText(caption));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((current) => (current === id ? "" : current)), 2000);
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
    <main
      className={
        sidebarCollapsed
          ? "app-frame workspace-page workspace-apple-ui translate-page share-page sidebar-collapsed-page"
          : "app-frame workspace-page workspace-apple-ui translate-page share-page"
      }
    >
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

      <section className={sidebarCollapsed ? "tool-layout translate-tool-layout sidebar-collapsed" : "tool-layout translate-tool-layout"}>
        <aside className={sidebarCollapsed ? "translation-sidebar is-collapsed" : "translation-sidebar"} aria-label={t.share.ariaParameters}>
          {sidebarCollapsed ? (
            <button
              className="sidebar-toggle"
              type="button"
              aria-label={t.share.expandParameters}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((current) => !current)}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <div className="translation-sidebar-body">
              <div
                className={sessionsExpanded ? "translation-session-bar is-expanded" : "translation-session-bar"}
                aria-label={t.share.sessionLabel}
                ref={sessionBarRef}
              >
                <div className="translation-session-topline">
                  <button
                    className="session-menu-button"
                    type="button"
                    aria-label={sessionsExpanded ? t.share.collapseParameters : t.share.switchSession}
                    aria-expanded={sessionsExpanded}
                    onClick={() => setSessionsExpanded((current) => !current)}
                  >
                    <Menu size={19} aria-hidden="true" />
                  </button>
                  <div className="translation-session-current">
                    <span>{currentSessionName}</span>
                    {currentSessionSummary ? <small>{formatSessionTime(currentSessionSummary.createdAt, relativeTimeNow)}</small> : null}
                  </div>
                  <button className="session-new-button" type="button" onClick={createNewSession} aria-label={t.share.newSession}>
                    <SquarePen size={17} aria-hidden="true" />
                    <span>{t.common.new}</span>
                  </button>
                </div>
                {sessionsExpanded ? (
                  <div className="translation-session-list" role="listbox" aria-label={t.share.switchSession}>
                    {sessionSummaries.map((session) => (
                      <div className={session.id === sessionId ? "translation-session-item is-active" : "translation-session-item"} key={session.id}>
                        <button className="translation-session-switch" type="button" onClick={() => switchSession(session.id)}>
                          <span>{session.name}</span>
                          <small>{formatSessionTime(session.createdAt, relativeTimeNow)}</small>
                        </button>
                        <button
                          className="session-archive-button"
                          type="button"
                          aria-label={`${t.share.archiveSession}: ${session.name}`}
                          title={t.common.archive}
                          onClick={() => archiveSession(session.id)}
                        >
                          <Archive size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="sidebar-section-heading">
                <div className="sidebar-title-row">
                  <h2>{t.share.setupTitle}</h2>
                  <button
                    className="sidebar-toggle"
                    type="button"
                    aria-label={t.share.collapseParameters}
                    aria-expanded={!sidebarCollapsed}
                    onClick={() => setSidebarCollapsed((current) => !current)}
                  >
                    <PanelLeftClose size={18} aria-hidden="true" />
                  </button>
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

              <div className="translation-sidebar-footer">
                <p className="sidebar-chat-hint">
                  <strong>{t.share.generate}</strong>
                  <span>{t.share.sidebarChatHint}</span>
                </p>
              </div>
            </div>
          )}
        </aside>

        <section className="conversation-shell" aria-label={t.share.ariaConversation}>
          <div className="conversation-panel">
            <div className="conversation-thread" ref={threadRef}>
              {messages.length ? (
                messages.map((message) => {
                  if (message.role === "user") {
                    return (
                      <div className="conversation-row user" key={message.id}>
                        <div className="chat-avatar">U</div>
                        <div className="chat-bubble">{message.text}</div>
                      </div>
                    );
                  }

                  if ("text" in message) {
                    return (
                      <div className="conversation-row agent" key={message.id}>
                        <div className="chat-avatar">P</div>
                        <div className="chat-bubble">{message.text}</div>
                      </div>
                    );
                  }

                  const caption = message.caption;
                  const cardCharCount = weightedLength(buildFullText(caption));
                  const cardOverLimit = cardCharCount > X_CHAR_LIMIT;
                  const cardIntentUrl = buildIntentUrl(caption);
                  const cardCopied = copiedId === message.id;

                  return (
                    <div className="share-result-card" key={message.id}>
                      <div className="share-result-head">
                        <h3>{t.share.resultTitle}</h3>
                        <span className={cardOverLimit ? "share-char-count is-over" : "share-char-count"}>
                          {t.share.charCount(cardCharCount, X_CHAR_LIMIT)}
                        </span>
                      </div>

                      {imageUrl ? (
                        <div className="share-image-preview">
                          <img src={imageUrl} alt={imageFile?.name ?? ""} />
                        </div>
                      ) : null}

                      <p className="share-tweet-text">{caption.text}</p>

                      {caption.hashtags.length ? (
                        <div className="tag-row">
                          {caption.hashtags.map((tag) => (
                            <span key={tag}>#{tag}</span>
                          ))}
                        </div>
                      ) : null}

                      {cardOverLimit ? (
                        <p className="field-helper field-error" role="alert">
                          {t.share.overLimit}
                        </p>
                      ) : null}

                      <p className="field-helper">{t.share.imageHint}</p>

                      <div className="share-actions">
                        <button className="ghost-button" type="button" onClick={() => copyCaption(caption, message.id)}>
                          {cardCopied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                          {cardCopied ? t.common.copied : t.share.copyText}
                        </button>
                        {imageUrl ? (
                          <button className="ghost-button" type="button" onClick={downloadImage}>
                            <Download size={16} aria-hidden="true" />
                            {t.share.downloadImage}
                          </button>
                        ) : null}
                        <a className="primary-button" href={cardIntentUrl} target="_blank" rel="noopener noreferrer">
                          <Twitter size={16} aria-hidden="true" />
                          {t.share.openX}
                        </a>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="conversation-empty">
                  <Twitter size={24} aria-hidden="true" />
                  <h3>{t.share.emptyTitle}</h3>
                  <p>{t.share.emptyText}</p>
                </div>
              )}
            </div>

            <div className="conversation-composer">
              <textarea
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    if (hasCaption) {
                      sendRefinement();
                    } else {
                      generate();
                    }
                  }
                }}
                placeholder={hasCaption ? t.share.composerPlaceholder : t.share.composerBeforeGenerate}
                rows={3}
                disabled={isGenerating}
              />
              <button
                className="primary-button icon-only"
                type="button"
                onClick={hasCaption ? sendRefinement : generate}
                disabled={isGenerating || !chatInput.trim() || (!hasCaption && !canGenerate)}
              >
                {isGenerating ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
                <span className="sr-only">{t.common.send}</span>
              </button>
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function getDefaultShareSessionState(t: Translation): PersistedShareState {
  return {
    version: shareSessionStateVersion,
    platform: platformOptions[0],
    restaurantName: t.share.defaults.restaurantName,
    headline: t.share.defaults.headline,
    audience: audienceOptions[0],
    language: defaultShareLanguage,
    extraNotes: t.share.defaults.initialPrompt,
    chatInput: t.share.defaults.initialPrompt,
    messages: [],
    sidebarCollapsed: false
  };
}

function getInitialShareChatInput(state: PersistedShareState, t: Translation) {
  if (state.chatInput.trim()) {
    return state.chatInput;
  }

  if (!state.messages.length) {
    return state.extraNotes || t.share.defaults.initialPrompt;
  }

  return "";
}

function ensureShareSessionId() {
  const url = new URL(window.location.href);
  const existingSessionId = url.searchParams.get(shareSessionQueryParam);

  if (existingSessionId) {
    writeActiveShareSessionId(existingSessionId);
    return existingSessionId;
  }

  const nextSessionId = readActiveShareSessionId() ?? createShareSessionId();
  url.searchParams.set(shareSessionQueryParam, nextSessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  writeActiveShareSessionId(nextSessionId);
  return nextSessionId;
}

function createShareSessionId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function replaceShareSessionUrl(sessionId: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(shareSessionQueryParam, sessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function readActiveShareSessionId() {
  return readStoredShareSessionId(window.sessionStorage, shareTabSessionStorageKey) ?? readStoredShareSessionId(window.localStorage, shareActiveSessionStorageKey);
}

function readStoredShareSessionId(storage: Storage, key: string) {
  try {
    const storedSessionId = storage.getItem(key);
    return storedSessionId || null;
  } catch {
    return null;
  }
}

function writeActiveShareSessionId(nextSessionId: string) {
  try {
    window.sessionStorage.setItem(shareTabSessionStorageKey, nextSessionId);
  } catch {
    // The URL remains the source of truth when storage is unavailable.
  }

  try {
    window.localStorage.setItem(shareActiveSessionStorageKey, nextSessionId);
  } catch {
    // A full localStorage should not break the workspace.
  }
}

function getShareSessionStorageKey(nextSessionId: string) {
  return `${shareSessionStoragePrefix}${nextSessionId}`;
}

function readShareSessionState(nextSessionId: string, t: Translation) {
  try {
    const rawState = window.localStorage.getItem(getShareSessionStorageKey(nextSessionId));

    if (!rawState) {
      return null;
    }

    return normalizeShareSessionState(JSON.parse(rawState), t);
  } catch {
    return null;
  }
}

function writeShareSessionState(nextSessionId: string, state: PersistedShareState) {
  try {
    writeActiveShareSessionId(nextSessionId);
    window.localStorage.setItem(getShareSessionStorageKey(nextSessionId), JSON.stringify(state));
  } catch {
    // A full localStorage should not break the workspace.
  }
}

function readShareSessionIndex() {
  try {
    const rawIndex = window.localStorage.getItem(shareSessionIndexStorageKey);

    if (!rawIndex) {
      return [];
    }

    return normalizeShareSessionIndex(JSON.parse(rawIndex)).sessions;
  } catch {
    return [];
  }
}

function writeShareSessionIndex(sessions: ShareSessionSummary[]) {
  const index: PersistedShareSessionIndex = {
    version: shareSessionStateVersion,
    sessions
  };

  try {
    window.localStorage.setItem(shareSessionIndexStorageKey, JSON.stringify(index));
  } catch {
    // Session switching can still work through the active URL.
  }
}

function normalizeShareSessionIndex(value: unknown): PersistedShareSessionIndex {
  if (!isRecord(value) || value.version !== shareSessionStateVersion || !Array.isArray(value.sessions)) {
    return { version: shareSessionStateVersion, sessions: [] };
  }

  return {
    version: shareSessionStateVersion,
    sessions: value.sessions.flatMap((session): ShareSessionSummary[] => {
      if (!isRecord(session) || typeof session.id !== "string" || typeof session.name !== "string" || typeof session.updatedAt !== "number") {
        return [];
      }

      return [{
        id: session.id,
        name: session.name,
        createdAt: typeof session.createdAt === "number" ? session.createdAt : session.updatedAt,
        updatedAt: session.updatedAt
      }];
    })
  };
}

function ensureShareSessionSummary(sessions: ShareSessionSummary[], summary: ShareSessionSummary) {
  if (sessions.some((session) => session.id === summary.id)) {
    return sessions;
  }

  return upsertShareSessionSummary(sessions, summary);
}

function upsertShareSessionSummary(sessions: ShareSessionSummary[], summary: ShareSessionSummary) {
  return [
    summary,
    ...sessions.filter((session) => session.id !== summary.id)
  ]
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .slice(0, 24);
}

function buildShareSessionName(restaurantName: string, headline: string, t: Translation) {
  const parts = [restaurantName, headline]
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (!parts.length) {
    return t.share.untitledSession;
  }

  return truncateText(parts.join(" · "), sessionNameMaxLength);
}

function isShareDefaultPrompt(value: string) {
  return defaultSharePrompts.includes(value.trim());
}

function isShareDefaultRestaurantName(value: string) {
  return defaultShareRestaurantNames.includes(value.trim());
}

function isShareDefaultHeadline(value: string) {
  return defaultShareHeadlines.includes(value.trim());
}

function normalizeShareSessionState(value: unknown, t: Translation): PersistedShareState | null {
  if (!isRecord(value) || value.version !== shareSessionStateVersion) {
    return null;
  }

  const fallback = getDefaultShareSessionState(t);

  return {
    version: shareSessionStateVersion,
    platform: readString(value.platform, fallback.platform),
    restaurantName: readShareDefaultString(value.restaurantName, fallback.restaurantName, defaultShareRestaurantNames),
    headline: readShareDefaultString(value.headline, fallback.headline, defaultShareHeadlines),
    audience: readString(value.audience, fallback.audience),
    language: readString(value.language, fallback.language),
    extraNotes: readString(value.extraNotes, fallback.extraNotes),
    chatInput: readString(value.chatInput, ""),
    messages: readShareMessages(value.messages, value.result),
    sidebarCollapsed: readBoolean(value.sidebarCollapsed, false)
  };
}

function readShareMessages(value: unknown, legacyResult: unknown): ShareChatMessage[] {
  if (Array.isArray(value)) {
    const messages: ShareChatMessage[] = [];

    for (const entry of value) {
      if (!isRecord(entry) || typeof entry.id !== "string") {
        continue;
      }

      if (entry.role === "user" && typeof entry.text === "string") {
        messages.push({ id: entry.id, role: "user", text: entry.text });
        continue;
      }

      if (entry.role === "agent") {
        if (typeof entry.text === "string") {
          messages.push({ id: entry.id, role: "agent", text: entry.text });
          continue;
        }

        const caption = readCaptionResult(entry.caption);
        if (caption) {
          messages.push({ id: entry.id, role: "agent", caption });
        }
      }
    }

    return messages;
  }

  const legacyCaption = readCaptionResult(legacyResult);
  if (legacyCaption) {
    return [{ id: createShareSessionId(), role: "agent", caption: legacyCaption }];
  }

  return [];
}

function readCaptionResult(value: unknown): CaptionResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  const text = typeof value.text === "string" ? value.text : "";
  const hashtags = Array.isArray(value.hashtags) ? value.hashtags.filter((tag): tag is string => typeof tag === "string") : [];

  if (!text && !hashtags.length) {
    return null;
  }

  return { text, hashtags };
}

function readString(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

function readShareDefaultString(value: unknown, fallback: string, defaults: string[]) {
  if (typeof value !== "string") {
    return fallback;
  }

  const trimmedValue = value.trim();
  return !trimmedValue || defaults.includes(trimmedValue) ? fallback : value;
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function truncateText(value: string, maxLength: number) {
  const characters = Array.from(value.trim());

  if (characters.length <= maxLength) {
    return value.trim();
  }

  return `${characters.slice(0, Math.max(0, maxLength - 1)).join("")}...`;
}

function formatSessionTime(timestamp: number, now: number) {
  const diffInSeconds = Math.max(0, Math.round((now - timestamp) / 1000));

  if (diffInSeconds < 60) {
    return "Just now";
  }

  const relativeTimeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const units = [
    { unit: "year", seconds: 31536000 },
    { unit: "month", seconds: 2592000 },
    { unit: "day", seconds: 86400 },
    { unit: "hour", seconds: 3600 },
    { unit: "minute", seconds: 60 }
  ] as const;
  const match = units.find((item) => diffInSeconds >= item.seconds) ?? units[units.length - 1];

  return relativeTimeFormatter.format(-Math.floor(diffInSeconds / match.seconds), match.unit);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
