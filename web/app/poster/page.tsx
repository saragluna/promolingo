"use client";

import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Send,
  Sparkles,
  SquarePen,
  TriangleAlert,
  X
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { fetchPosterStyles, generatePoster, PosterResponse, PosterReview } from "../api-client";
import { copyImageToClipboard, downloadImageFile, getImageActionClass, getImageActionId, ImageActionKind } from "../image-actions";
import { Translation, translations, useI18n } from "../i18n";
import {
  createUploadedImages,
  getUploadedImageSessionTitle,
  readUploadedImages,
  removeUploadedImageAtIndex,
  UploadedImage
} from "../uploaded-images";
import { deleteSessionUploadedFiles, readSessionUploadedFiles, writeSessionUploadedFiles } from "../uploaded-file-store";

type ChatMessage = {
  id: string;
  role: "user";
  text: string;
} | {
  id: string;
  role: "agent";
  text?: string;
  resultIds?: string[];
};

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
  name: string;
  size: number;
  type: string;
  width: number;
  height: number;
  review?: PosterReview | null;
  rejected?: boolean;
};

type PersistedPosterState = {
  version: 1;
  restaurantName: string;
  format: string;
  style: string;
  audience: string;
  palette: string;
  language: string;
  headline: string;
  offer: string;
  prompt: string;
  uploadedFile?: string;
  uploadedImages: UploadedImage[];
  imageSummaryOpen: boolean;
  results: PosterResult[];
  pinnedPoster: PosterResult | null;
  sidebarCollapsed: boolean;
  chatInput: string;
  messages: ChatMessage[];
};

type PosterSessionSummary = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

type PersistedPosterSessionIndex = {
  version: 1;
  sessions: PosterSessionSummary[];
};

const posterNoneOption = "None";
const posterCustomOption = "__custom__";
const posterFormats = ["Square social post", "Story poster", "A4 menu insert", "Delivery banner", posterNoneOption];
const posterStyles = ["Clean editorial", "Bold launch", "Warm neighborhood", "Premium dining", "Festival menu", posterNoneOption];
const audienceOptions = ["Local diners", "Tourists", "Office lunch crowd", "Family dinner", "Delivery customers", posterNoneOption];
const paletteOptions = ["Brand blue and cyan", "Charcoal and gold", "Fresh green and white", "Tomato red and cream", posterNoneOption];
const posterSessionQueryParam = "session";
const posterSessionStateVersion = 1;
const posterSessionStoragePrefix = "promolingo:poster-session:";
const posterSessionIndexStorageKey = "promolingo:poster-session-index";
const posterActiveSessionStorageKey = "promolingo:poster-active-session";
const posterTabSessionStorageKey = "promolingo:poster-tab-session";
const posterUploadedFileScope = "poster";
const sessionNameMaxLength = 42;
const legacyPosterDefaultValues: Partial<Record<keyof Translation["poster"]["defaults"], string[]>> = {
  headline: [
    "Charcoal Chicken Rice",
    "炭烤鸡肉饭",
    "炭火チキンライス",
    "숯불 치킨 라이스",
    "Arroz con pollo a la brasa",
    "Riz au poulet grillé au charbon",
    "Holzkohle-Hähnchenreis",
    "Riso con pollo alla brace",
    "Arroz com frango na brasa",
    "أرز بالدجاج المشوي على الفحم"
  ]
};

export default function PosterPage() {
  const { t } = useI18n();
  const [restaurantName, setRestaurantName] = useState(() => t.poster.defaults.restaurantName);
  const [format, setFormat] = useState(posterFormats[0]);
  const [style, setStyle] = useState(posterStyles[0]);
  const [audience, setAudience] = useState(audienceOptions[0]);
  const [palette, setPalette] = useState(paletteOptions[0]);
  const [language, setLanguage] = useState(() => t.poster.defaults.outputLanguage);
  const [headline, setHeadline] = useState(() => t.poster.defaults.headline);
  const [offer, setOffer] = useState(() => t.poster.defaults.offer);
  const [prompt, setPrompt] = useState(() => t.poster.defaults.creativeDirection);
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [imageSummaryOpen, setImageSummaryOpen] = useState(true);
  const [results, setResults] = useState<PosterResult[]>([]);
  const [pinnedPoster, setPinnedPoster] = useState<PosterResult | null>(null);
  const [backendPosterStyles, setBackendPosterStyles] = useState<string[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [clickedActionId, setClickedActionId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [sessionSummaries, setSessionSummaries] = useState<PosterSessionSummary[]>([]);
  const [sessionsExpanded, setSessionsExpanded] = useState(false);
  const [relativeTimeNow, setRelativeTimeNow] = useState(() => Date.now());
  const sessionBarRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const hasRestoredSessionRef = useRef(false);
  const uploadRestoreRequestRef = useRef(0);

  useEffect(() => {
    let active = true;

    fetchPosterStyles()
      .then((styles) => {
        if (active) {
          setBackendPosterStyles(styles);
        }
      })
      .catch(() => {
        // Style loading is optional; unsupported UI styles are folded into the prompt.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const nextSessionId = ensurePosterSessionId();
    const persistedState = readPosterSessionState(nextSessionId, t);
    const initialState = persistedState ?? getDefaultPosterSessionState(t);
    applyPosterSessionState(initialState);
    restoreUploadedFilesForSession(nextSessionId, initialState.uploadedImages);

    const sessionName = buildPosterSessionName(initialState.uploadedImages, initialState.format, t);
    const now = Date.now();
    const nextSessionSummaries = ensurePosterSessionSummary(readPosterSessionIndex(), {
      id: nextSessionId,
      name: sessionName,
      createdAt: now,
      updatedAt: now
    });

    setSessionSummaries(nextSessionSummaries);
    writePosterSessionIndex(nextSessionSummaries);
    setSessionId(nextSessionId);
    hasRestoredSessionRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId || !hasRestoredSessionRef.current) {
      return;
    }

    const nextState = {
      version: posterSessionStateVersion,
      restaurantName,
      format,
      style,
      audience,
      palette,
      language,
      headline,
      offer,
      prompt,
      uploadedImages,
      imageSummaryOpen,
      results,
      pinnedPoster,
      sidebarCollapsed,
      chatInput,
      messages
    } satisfies PersistedPosterState;

    const sessionName = buildPosterSessionName(uploadedImages, format, t);
    writePosterSessionState(sessionId, nextState);
    setSessionSummaries((current) => {
      const currentSession = current.find((session) => session.id === sessionId);
      const nextSessionSummaries = upsertPosterSessionSummary(current, {
        id: sessionId,
        name: sessionName,
        createdAt: currentSession?.createdAt ?? Date.now(),
        updatedAt: Date.now()
      });

      writePosterSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
    });
  }, [
    audience,
    chatInput,
    format,
    headline,
    imageSummaryOpen,
    language,
    messages,
    offer,
    palette,
    pinnedPoster,
    prompt,
    restaurantName,
    results,
    sessionId,
    sidebarCollapsed,
    style,
    t,
    uploadedImages
  ]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setRelativeTimeNow(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  useEffect(() => {
    setRestaurantName((current) => (isPosterDefaultValue(current, "restaurantName") ? t.poster.defaults.restaurantName : current));
    setHeadline((current) => (isPosterDefaultValue(current, "headline") ? t.poster.defaults.headline : current));
    setOffer((current) => (isPosterDefaultValue(current, "offer") ? t.poster.defaults.offer : current));
    setLanguage((current) => (isPosterDefaultValue(current, "outputLanguage") ? t.poster.defaults.outputLanguage : current));
    setPrompt((current) => (isPosterDefaultValue(current, "creativeDirection") ? t.poster.defaults.creativeDirection : current));
    setChatInput((current) => {
      if (results.length || messages.length) {
        return current;
      }

      return !current.trim() || isPosterDefaultValue(current, "creativeDirection") ? t.poster.defaults.creativeDirection : current;
    });
  }, [
    messages.length,
    results.length,
    t.poster.defaults.creativeDirection,
    t.poster.defaults.headline,
    t.poster.defaults.offer,
    t.poster.defaults.outputLanguage,
    t.poster.defaults.restaurantName
  ]);

  useEffect(() => {
    if (!hasRestoredSessionRef.current) {
      return;
    }

    setSessionSummaries((current) => {
      const nextSessionSummaries = current.map((session) => {
        const state = readPosterSessionState(session.id, t);

        if (!state) {
          return session;
        }

        return {
          ...session,
          name: buildPosterSessionName(state.uploadedImages, state.format, t)
        };
      });

      writePosterSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
    });
  }, [t]);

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
  const currentSessionName = currentSessionSummary?.name ?? buildPosterSessionName(uploadedImages, format, t);
  const posterOptionValues: Array<[string, string[]]> = [
    [format, posterFormats],
    [style, posterStyles],
    [audience, audienceOptions],
    [palette, paletteOptions]
  ];
  const customPosterOptionMissing = posterOptionValues.some(([value, options]) => isMissingPosterCustomValue(value, options));
  const canGeneratePosters = uploadedImages.length > 0 && uploadedFiles.length > 0 && !customPosterOptionMissing;

  function applyPosterSessionState(state: PersistedPosterState) {
    setRestaurantName(state.restaurantName);
    setFormat(state.format);
    setStyle(state.style);
    setAudience(state.audience);
    setPalette(state.palette);
    setLanguage(state.language);
    setHeadline(state.headline);
    setOffer(state.offer);
    setPrompt(state.prompt);
    setUploadedImages(state.uploadedImages);
    uploadRestoreRequestRef.current += 1;
    setUploadedFiles([]);
    setImageSummaryOpen(state.imageSummaryOpen);
    setResults(state.results);
    setPinnedPoster(state.pinnedPoster);
    setSidebarCollapsed(state.sidebarCollapsed);
    setChatInput(getInitialPosterChatInput(state, t));
    setMessages(state.messages);
    setError("");
  }

  function restoreUploadedFilesForSession(nextSessionId: string, nextUploadedImages: UploadedImage[]) {
    const requestId = uploadRestoreRequestRef.current + 1;
    uploadRestoreRequestRef.current = requestId;
    setUploadedFiles([]);

    void readSessionUploadedFiles(posterUploadedFileScope, nextSessionId, nextUploadedImages)
      .then((files) => {
        if (uploadRestoreRequestRef.current === requestId) {
          setUploadedFiles(files);
        }
      });
  }

  function persistUploadedFilesForSession(nextFiles: File[]) {
    if (!sessionId) {
      return;
    }

    void writeSessionUploadedFiles(posterUploadedFileScope, sessionId, nextFiles);
  }

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    const selectedFiles = files ? Array.from(files) : [];
    const selectedImages = createUploadedImages(selectedFiles);

    if (selectedImages.length) {
      setUploadedImages((current) => [...current, ...selectedImages]);
      setUploadedFiles((current) => {
        const nextFiles = [...current, ...selectedFiles];
        persistUploadedFilesForSession(nextFiles);
        return nextFiles;
      });
      setError("");
    }

    event.target.value = "";
  }

  function removeUploadedImage(index: number) {
    setUploadedImages((current) => removeUploadedImageAtIndex(current, index));
    setUploadedFiles((current) => {
      const nextFiles = current.filter((_, currentIndex) => currentIndex !== index);
      persistUploadedFilesForSession(nextFiles);
      return nextFiles;
    });
  }

  async function generatePosters() {
    const message = chatInput.trim();
    if (!canGeneratePosters || !message || isGenerating || isRefining) {
      if (!uploadedFiles.length) {
        setError(t.common.uploadRequired);
      }
      return;
    }

    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", text: message }
    ]);
    setPrompt(message);
    setChatInput("");
    setIsGenerating(true);
    setError("");

    try {
      const nextPoster = await requestPosterGeneration({ promptOverride: message, resultIndex: results.length });

      setResults((current) => [...current, nextPoster]);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", resultIds: [nextPoster.id] }
      ]);
      setPinnedPoster(null);
      setImageSummaryOpen(false);
    } catch (generationError) {
      const message = generationError instanceof Error ? generationError.message : t.common.generationFailed;
      setError(message);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", text: message }
      ]);
    } finally {
      setIsGenerating(false);
    }
  }

  async function refinePosters() {
    const message = chatInput.trim();
    if (!message || results.length === 0 || isGenerating || isRefining) {
      return;
    }

    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", text: message }
    ]);
    setChatInput("");
    setIsRefining(true);
    setError("");

    try {
      const nextPoster = await requestPosterGeneration({ refinement: message, resultIndex: results.length });

      setResults((current) => [...current, nextPoster]);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", resultIds: [nextPoster.id] }
      ]);
    } catch (generationError) {
      const message = generationError instanceof Error ? generationError.message : t.common.generationFailed;
      setError(message);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", text: message }
      ]);
    } finally {
      setIsRefining(false);
    }
  }

  async function requestPosterGeneration({ promptOverride, refinement, resultIndex }: { promptOverride?: string; refinement?: string; resultIndex: number }) {
    const nextPrompt = promptOverride ?? prompt;
    const response = await generatePoster({
      images: uploadedFiles,
      style: getPosterBackendStyle(style, backendPosterStyles),
      prompt: nextPrompt || undefined,
      restaurantName: restaurantName || undefined,
      additionalDetails: buildPosterAdditionalDetails(refinement)
    });

    return buildPosterResultFromResponse(response, resultIndex);
  }

  function buildPosterAdditionalDetails(refinement?: string) {
    return [
      format !== posterNoneOption ? `Poster format: ${format}.` : "",
      style !== posterNoneOption ? `Visual style: ${style}.` : "",
      audience !== posterNoneOption ? `Target audience: ${audience}.` : "",
      palette !== posterNoneOption ? `Colour palette: ${palette}.` : "",
      headline ? `Campaign theme: ${headline}.` : "",
      offer ? `Supporting copy: ${offer}.` : "",
      language ? `Output language: ${language}.` : "",
      refinement ? `Revision request: ${refinement}.` : ""
    ]
      .filter(Boolean)
      .join(" ");
  }

  function buildPosterResultFromResponse(response: PosterResponse, resultIndex: number): PosterResult {
    return {
      id: response.storageKey || crypto.randomUUID(),
      title: restaurantName || headline || `Poster ${resultIndex + 1}`,
      format,
      style,
      headline,
      subcopy: offer,
      prompt: response.prompt,
      imageUrl: response.imageUrl,
      palette,
      name: getGeneratedPosterName(response.storageKey, resultIndex),
      size: 0,
      type: "image/png",
      width: 900,
      height: 1125,
      review: response.review ?? null,
      rejected: response.rejected ?? false
    };
  }

  async function copyImage(imageUrl: string, id: string) {
    markImageActionClicked(id, "copy");

    try {
      await copyImageToClipboard(imageUrl);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(""), 1400);
    } catch (err) {
      console.warn("Could not copy image.", err);
    }
  }

  async function downloadImage(imageUrl: string, fileName: string, id: string) {
    markImageActionClicked(id, "download");

    try {
      await downloadImageFile(imageUrl, fileName);
    } catch (err) {
      console.warn("Could not download image.", err);
    }
  }

  function markImageActionClicked(id: string, action: ImageActionKind) {
    const nextActionId = getImageActionId(id, action);
    setClickedActionId(nextActionId);
    window.setTimeout(() => {
      setClickedActionId((current) => (current === nextActionId ? "" : current));
    }, 220);
  }

  function togglePinnedPoster(poster: PosterResult) {
    if (pinnedPoster?.id === poster.id && imageSummaryOpen) {
      setImageSummaryOpen(false);
      return;
    }

    setPinnedPoster(poster);
    setImageSummaryOpen(true);
  }

  function createNewSession() {
    const nextSessionId = createPosterSessionId();
    const nextState = getDefaultPosterSessionState(t);
    const now = Date.now();
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildPosterSessionName(nextState.uploadedImages, nextState.format, t),
      createdAt: now,
      updatedAt: now
    };
    const nextSessionSummaries = upsertPosterSessionSummary(sessionSummaries, nextSessionSummary);

    applyPosterSessionState(nextState);
    setSessionSummaries(nextSessionSummaries);
    writePosterSessionIndex(nextSessionSummaries);
    writePosterSessionState(nextSessionId, nextState);
    writeActivePosterSessionId(nextSessionId);
    replacePosterSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function switchSession(nextSessionId: string) {
    if (!nextSessionId || nextSessionId === sessionId) {
      return;
    }

    const persistedState = readPosterSessionState(nextSessionId, t) ?? getDefaultPosterSessionState(t);
    applyPosterSessionState(persistedState);
    restoreUploadedFilesForSession(nextSessionId, persistedState.uploadedImages);
    writeActivePosterSessionId(nextSessionId);
    replacePosterSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function archiveSession(archivedSessionId: string) {
    const nextSessionSummaries = sessionSummaries.filter((session) => session.id !== archivedSessionId);
    writePosterSessionIndex(nextSessionSummaries);
    void deleteSessionUploadedFiles(posterUploadedFileScope, archivedSessionId);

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

    const nextSessionId = createPosterSessionId();
    const nextState = getDefaultPosterSessionState(t);
    const now = Date.now();
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildPosterSessionName(nextState.uploadedImages, nextState.format, t),
      createdAt: now,
      updatedAt: now
    };

    applyPosterSessionState(nextState);
    setSessionSummaries([nextSessionSummary]);
    writePosterSessionIndex([nextSessionSummary]);
    writePosterSessionState(nextSessionId, nextState);
    writeActivePosterSessionId(nextSessionId);
    replacePosterSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
  }

  return (
    <main
      className={
        sidebarCollapsed
          ? "app-frame workspace-page workspace-apple-ui translate-page poster-page sidebar-collapsed-page"
          : "app-frame workspace-page workspace-apple-ui translate-page poster-page"
      }
    >
      <WorkspaceHeader active="poster" />

      <section className={sidebarCollapsed ? "tool-layout translate-tool-layout sidebar-collapsed" : "tool-layout translate-tool-layout"}>
        <aside className={sidebarCollapsed ? "translation-sidebar is-collapsed" : "translation-sidebar"} aria-label={t.poster.ariaParameters}>
          {sidebarCollapsed ? (
            <button
              className="sidebar-toggle"
              type="button"
              aria-label={t.poster.expandParameters}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((current) => !current)}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <div className="translation-sidebar-body">
              <div
                className={sessionsExpanded ? "translation-session-bar is-expanded" : "translation-session-bar"}
                aria-label={t.poster.sessionLabel}
                ref={sessionBarRef}
              >
                <div className="translation-session-topline">
                  <button
                    className="session-menu-button"
                    type="button"
                    aria-label={sessionsExpanded ? t.poster.collapseParameters : t.poster.switchSession}
                    aria-expanded={sessionsExpanded}
                    onClick={() => setSessionsExpanded((current) => !current)}
                  >
                    <Menu size={19} aria-hidden="true" />
                  </button>
                  <div className="translation-session-current">
                    <span>{currentSessionName}</span>
                    {currentSessionSummary ? <small>{formatSessionTime(currentSessionSummary.createdAt, relativeTimeNow)}</small> : null}
                  </div>
                  <button className="session-new-button" type="button" onClick={createNewSession} aria-label={t.poster.newSession}>
                    <SquarePen size={17} aria-hidden="true" />
                    <span>{t.common.new}</span>
                  </button>
                </div>
                {sessionsExpanded ? (
                  <div className="translation-session-list" role="listbox" aria-label={t.poster.switchSession}>
                    {sessionSummaries.map((session) => (
                      <div className={session.id === sessionId ? "translation-session-item is-active" : "translation-session-item"} key={session.id}>
                        <button className="translation-session-switch" type="button" onClick={() => switchSession(session.id)}>
                          <span>{session.name}</span>
                          <small>{formatSessionTime(session.createdAt, relativeTimeNow)}</small>
                        </button>
                        <button
                          className="session-archive-button"
                          type="button"
                          aria-label={`${t.poster.archiveSession}: ${session.name}`}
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
                  <h2>{t.poster.setupTitle}</h2>
                  <button
                    className="sidebar-toggle"
                    type="button"
                    aria-label={t.poster.collapseParameters}
                    aria-expanded={!sidebarCollapsed}
                    onClick={() => setSidebarCollapsed((current) => !current)}
                  >
                    <PanelLeftClose size={18} aria-hidden="true" />
                  </button>
                </div>
                <p>{t.poster.setupDescription}</p>
              </div>

              <div className="parameter-field">
                <span className="field-title">{t.poster.uploadImage}</span>
                <div className={uploadedImages.length ? "upload-control has-uploaded-file" : "upload-control"}>
                  <button className="upload-inline upload-button upload-add-button" type="button" onClick={() => uploadInputRef.current?.click()}>
                    <span>{t.poster.uploadImage}</span>
                  </button>
                  <input className="file-upload-input" ref={uploadInputRef} type="file" accept="image/*" multiple onChange={handleUpload} />
                  {uploadedImages.length ? (
                    <div className="uploaded-image-list">
                      {uploadedImages.map((image, index) => (
                        <div className="uploaded-image-chip" key={`${image.name}-${image.size}-${image.lastModified}-${index}`}>
                          <span title={image.name}>{image.name}</span>
                          <button
                            className="uploaded-image-remove"
                            type="button"
                            aria-label={`${t.poster.removeUploadedImage}: ${image.name}`}
                            onClick={() => removeUploadedImage(index)}
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
                <p className="field-helper">{t.poster.uploadHelp}</p>
              </div>

              <label className="parameter-field">
                <span className="field-title">{t.poster.restaurantName}</span>
                <input value={restaurantName} onChange={(event) => setRestaurantName(event.target.value)} />
                <span className="field-helper">{t.poster.restaurantNameHelp}</span>
              </label>

              <label className="parameter-field">
                <span className="field-title">{t.poster.posterHeadline}</span>
                <input value={headline} onChange={(event) => setHeadline(event.target.value)} />
                <span className="field-helper">{t.poster.headlineHelp}</span>
              </label>

              <div className="field-grid two">
                <PosterOptionField
                  label={t.poster.format}
                  value={format}
                  options={posterFormats}
                  optionLabels={t.poster.options.formats}
                  helper={t.poster.formatHelp}
                  customLabel={t.poster.customOption}
                  customPlaceholder={t.poster.customFormatPlaceholder}
                  onChange={setFormat}
                />
                <PosterOptionField
                  label={t.poster.style}
                  value={style}
                  options={posterStyles}
                  optionLabels={t.poster.options.styles}
                  helper={t.poster.styleHelp}
                  customLabel={t.poster.customOption}
                  customPlaceholder={t.poster.customStylePlaceholder}
                  onChange={setStyle}
                />
              </div>

              <PosterOptionField
                label={t.poster.audience}
                value={audience}
                options={audienceOptions}
                optionLabels={t.poster.options.audiences}
                helper={t.poster.audienceHelp}
                customLabel={t.poster.customOption}
                customPlaceholder={t.poster.customAudiencePlaceholder}
                onChange={setAudience}
              />

              <PosterOptionField
                label={t.poster.palette}
                value={palette}
                options={paletteOptions}
                optionLabels={t.poster.options.palettes}
                helper={t.poster.paletteHelp}
                customLabel={t.poster.customOption}
                customPlaceholder={t.poster.customPalettePlaceholder}
                onChange={setPalette}
              />

              {error ? (
                <p className="field-helper field-error" role="alert">
                  {t.common.generationFailed}: {error}
                </p>
              ) : null}

              <div className="translation-sidebar-footer">
                <p className="sidebar-chat-hint">
                  <strong>{t.poster.generate}</strong>
                  <span>{t.poster.sidebarChatHint}</span>
                </p>
              </div>
            </div>
          )}
        </aside>

        <section
          className={pinnedPoster && imageSummaryOpen ? "conversation-shell has-image-summary is-summary-open" : "conversation-shell"}
          aria-label={t.poster.ariaConversation}
        >
          {pinnedPoster ? (
            <button
              className="image-summary-toggle"
              type="button"
              aria-label={imageSummaryOpen ? t.poster.hideDetails : t.poster.showDetails}
              aria-expanded={imageSummaryOpen}
              onClick={() => setImageSummaryOpen((current) => !current)}
            >
              {imageSummaryOpen ? <PanelRightClose size={17} aria-hidden="true" /> : <PanelRightOpen size={17} aria-hidden="true" />}
            </button>
          ) : null}
          <PosterChatWorkspace
            messages={messages}
            value={chatInput}
            onChange={setChatInput}
            onSend={results.length ? refinePosters : generatePosters}
            disabled={!results.length && !canGeneratePosters}
            isLocked={isGenerating}
            isSending={isRefining}
            results={results}
            onPinPoster={togglePinnedPoster}
            copiedId={copiedId}
            clickedActionId={clickedActionId}
            onCopy={copyImage}
            onDownload={downloadImage}
            t={t}
          />
          {pinnedPoster && imageSummaryOpen ? <PosterSummaryPanel poster={pinnedPoster} t={t} /> : null}
        </section>
      </section>
    </main>
  );
}

function WorkspaceHeader({ active }: { active: "translate" | "poster" | "share" }) {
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
        <Link className={active === "share" ? "nav-link active" : "nav-link"} href="/share">
          {t.common.share}
        </Link>
      </nav>
    </header>
  );
}

function PosterOptionField({
  label,
  value,
  options,
  optionLabels,
  helper,
  customLabel,
  customPlaceholder,
  onChange
}: {
  label: string;
  value: string;
  options: string[];
  optionLabels: Partial<Record<string, string>>;
  helper: string;
  customLabel: string;
  customPlaceholder: string;
  onChange: (value: string) => void;
}) {
  const selectValue = options.includes(value) ? value : posterCustomOption;
  const customValueMissing = selectValue === posterCustomOption && value.trim().length === 0;

  return (
    <label className="parameter-field">
      <span className="field-title">{label}</span>
      <select
        value={selectValue}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange(nextValue === posterCustomOption ? "" : nextValue);
        }}
      >
        {options.map((option) => (
          <option value={option} key={option}>
            {optionLabels[option] ?? option}
          </option>
        ))}
        <option value={posterCustomOption}>{customLabel}</option>
      </select>
      {selectValue === posterCustomOption ? (
        <input
          className={customValueMissing ? "is-invalid" : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={customPlaceholder}
          aria-invalid={customValueMissing}
        />
      ) : null}
      <span className="field-helper">{helper}</span>
    </label>
  );
}

function isMissingPosterCustomValue(value: string, options: string[]) {
  return !options.includes(value) && value.trim().length === 0;
}

function getPosterBackendStyle(style: string, backendPosterStyles: string[]) {
  const normalizedStyle = style.trim().toLowerCase();

  if (!normalizedStyle || normalizedStyle === posterNoneOption.toLowerCase()) {
    return undefined;
  }

  const matchedBackendStyle = backendPosterStyles.find((option) => option.toLowerCase() === normalizedStyle);

  if (matchedBackendStyle) {
    return matchedBackendStyle;
  }

  const styleMap: Record<string, string> = {
    "Clean editorial": "minimalist",
    "Bold launch": "bold",
    "Warm neighborhood": "rustic",
    "Premium dining": "luxury",
    "Festival menu": "playful"
  };
  const mappedStyle = styleMap[style];

  if (!mappedStyle) {
    return undefined;
  }

  if (!backendPosterStyles.length || backendPosterStyles.some((option) => option.toLowerCase() === mappedStyle)) {
    return mappedStyle;
  }

  return undefined;
}

function getGeneratedPosterName(storageKey: string | undefined, resultIndex: number) {
  const storageFileName = storageKey?.split(/[\\/]/).filter(Boolean).pop();

  if (storageFileName) {
    return storageFileName;
  }

  return `generated-poster-${resultIndex + 1}.png`;
}

function PosterPreview({ poster }: { poster: PosterResult }) {
  return (
    <div className="poster-preview">
      <img src={poster.imageUrl} alt="" />
      <div className="poster-overlay">
        <span>{poster.style}</span>
        <h4>{poster.headline}</h4>
        <p>{poster.subcopy}</p>
      </div>
    </div>
  );
}

function PosterChatWorkspace({
  messages,
  value,
  onChange,
  onSend,
  disabled,
  isLocked,
  isSending,
  results,
  onPinPoster,
  copiedId,
  clickedActionId,
  onCopy,
  onDownload,
  t
}: {
  messages: ChatMessage[];
  value: string;
  onChange: (value: string) => void;
  onSend: () => void | Promise<void>;
  disabled: boolean;
  isLocked: boolean;
  isSending: boolean;
  results: PosterResult[];
  onPinPoster: (poster: PosterResult) => void;
  copiedId: string;
  clickedActionId: string;
  onCopy: (imageUrl: string, id: string) => Promise<void>;
  onDownload: (imageUrl: string, fileName: string, id: string) => Promise<void>;
  t: Translation;
}) {
  const outputRefs = useRef<Record<string, HTMLElement | null>>({});
  const threadRef = useRef<HTMLDivElement | null>(null);
  const resultLookup = new Map(results.map((poster) => [poster.id, poster]));
  const hasAgentResultMessages = messages.some((message) => message.role === "agent" && message.resultIds?.some((resultId) => resultLookup.has(resultId)));
  const threadMessages: ChatMessage[] = hasAgentResultMessages || !results.length
    ? messages
    : [
      { id: "legacy-poster-results", role: "agent", resultIds: results.map((poster) => poster.id) },
      ...messages
    ];

  useEffect(() => {
    if (!threadMessages.length) {
      return;
    }

    const thread = threadRef.current;
    if (!thread) {
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      thread.scrollTo({ top: thread.scrollHeight, behavior: "smooth" });
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [threadMessages.length]);

  function jumpToOutput(id: string) {
    outputRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className="conversation-panel">
      {results.length ? <PosterOutputNavigator outputs={results} onJump={jumpToOutput} t={t} /> : null}
      <div className="conversation-thread" ref={threadRef}>
        {threadMessages.map((message) => {
          if (message.role === "user") {
            return (
              <div className="conversation-row user" key={message.id}>
                <div className="chat-avatar">U</div>
                <div className="chat-bubble">{message.text}</div>
              </div>
            );
          }

          const messageResults = (message.resultIds ?? [])
            .map((resultId) => resultLookup.get(resultId))
            .filter((poster): poster is PosterResult => Boolean(poster));

          if (messageResults.length) {
            return (
              <div className="conversation-row agent generated-image-row" key={message.id}>
                <div className="chat-avatar">P</div>
                <div className="generated-image-stack">
                  {messageResults.map((poster) => (
                    <GeneratedPosterImageCard
                      clickedActionId={clickedActionId}
                      copiedId={copiedId}
                      key={poster.id}
                      onCopy={onCopy}
                      onDownload={onDownload}
                      onPinPoster={onPinPoster}
                      outputRef={(node) => {
                        outputRefs.current[poster.id] = node;
                      }}
                      poster={poster}
                      t={t}
                    />
                  ))}
                </div>
              </div>
            );
          }

          return message.text ? (
            <div className="conversation-row agent" key={message.id}>
              <div className="chat-avatar">P</div>
              <div className="chat-bubble">{message.text}</div>
            </div>
          ) : null;
        })}

        {!results.length ? (
          <div className="conversation-empty">
            <Sparkles size={24} aria-hidden="true" />
            <h3>{t.poster.emptyTitle}</h3>
            <p>{t.poster.emptyText}</p>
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
          placeholder={disabled ? t.poster.composerBeforeGenerate : t.poster.composerPlaceholder}
          rows={3}
          disabled={isLocked || isSending}
        />
        <button className="primary-button icon-only" type="button" onClick={onSend} disabled={disabled || isLocked || isSending || !value.trim()}>
          {isSending || isLocked ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
          <span className="sr-only">{t.common.send}</span>
        </button>
      </div>
    </div>
  );
}

function GeneratedPosterImageCard({
  clickedActionId,
  copiedId,
  onCopy,
  onDownload,
  onPinPoster,
  outputRef,
  poster,
  t
}: {
  clickedActionId: string;
  copiedId: string;
  onCopy: (imageUrl: string, id: string) => Promise<void>;
  onDownload: (imageUrl: string, fileName: string, id: string) => Promise<void>;
  onPinPoster: (poster: PosterResult) => void;
  outputRef: (node: HTMLElement | null) => void;
  poster: PosterResult;
  t: Translation;
}) {
  const copyActionId = getImageActionId(poster.id, "copy");
  const downloadActionId = getImageActionId(poster.id, "download");

  return (
    <article
      className="generated-image-message"
      id={`output-${poster.id}`}
      ref={outputRef}
    >
      <div className="generated-image-card poster-generated-card">
        <button className="generated-image-open" type="button" onClick={() => onPinPoster(poster)} aria-label={t.poster.pinPoster(poster.title)}>
          <PosterPreview poster={poster} />
        </button>
        <div className="generated-image-actions">
          <button className={getImageActionClass(clickedActionId === copyActionId)} type="button" onClick={() => onCopy(poster.imageUrl, poster.id)} aria-label={t.poster.copyPoster(poster.title)}>
            <Copy size={14} aria-hidden="true" />
            <span className="sr-only">{copiedId === poster.id ? t.common.copied : t.common.copy}</span>
          </button>
          <button className={getImageActionClass(clickedActionId === downloadActionId)} type="button" onClick={() => onDownload(poster.imageUrl, poster.name, poster.id)} aria-label={t.poster.downloadPoster(poster.title)}>
            <Download size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <PosterReviewPanel review={poster.review} />
    </article>
  );
}

function PosterReviewPanel({ review }: { review?: PosterReview | null }) {
  if (!review) {
    return null;
  }

  // The review agent was unavailable; show a neutral, quiet notice.
  if (review.error || review.meetsRequirements === null) {
    return (
      <div className="poster-review-badge poster-review-unavailable" role="status">
        <span className="poster-review-badge-label">Review unavailable</span>
      </div>
    );
  }

  const passed = review.meetsRequirements === true;
  const issueCount = review.issues.length;

  // Passed posters just show a compact green badge — no need to expand.
  if (passed) {
    return (
      <div className="poster-review-badge poster-review-pass" role="status">
        <CheckCircle2 size={15} aria-hidden="true" />
        <span className="poster-review-badge-label">Approved by review</span>
      </div>
    );
  }

  // Rejected posters: a badge that expands to the reasons on demand.
  return (
    <details className="poster-review-details poster-review-revise">
      <summary className="poster-review-badge">
        <TriangleAlert size={15} aria-hidden="true" />
        <span className="poster-review-badge-label">
          Needs revision{issueCount ? ` · ${issueCount} issue${issueCount > 1 ? "s" : ""}` : ""}
        </span>
        <span className="poster-review-badge-toggle" aria-hidden="true" />
      </summary>
      <div className="poster-review-body">
        {review.summary ? <p className="poster-review-summary">{review.summary}</p> : null}
        {issueCount ? (
          <ul className="poster-review-issues">
            {review.issues.map((issue, index) => (
              <li key={index} className={`poster-review-issue severity-${issue.severity}`}>
                <span className="poster-review-issue-meta">
                  {issue.category} · {issue.severity}
                </span>
                <span className="poster-review-issue-detail">{issue.detail}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}

function PosterOutputNavigator({ outputs, onJump, t }: { outputs: PosterResult[]; onJump: (id: string) => void; t: Translation }) {
  return (
    <nav className="output-navigator" aria-label={t.poster.outputNavigation}>
      <div className="output-navigator-track">
        {outputs.map((output, index) => (
          <button
            className="output-navigator-item"
            type="button"
            key={output.id}
            style={{ aspectRatio: `${output.width} / ${output.height}` }}
            onClick={() => onJump(output.id)}
            aria-label={t.poster.goToOutput(index + 1)}
          >
            <img src={output.imageUrl} alt="" />
          </button>
        ))}
      </div>
    </nav>
  );
}

function PosterSummaryPanel({ poster, t }: { poster: PosterResult; t: Translation }) {
  return (
    <aside className="image-summary-panel" aria-label={t.poster.detailsLabel}>
      <div className="image-summary-header">
        <div>
          <p className="eyebrow">{t.poster.pinnedPoster}</p>
          <h2>{t.poster.posterDetails}</h2>
        </div>
      </div>

      <div className="image-detail-list">
        <DetailRow label={t.translate.detailRows.fileName} value={poster.name} />
        <DetailRow label={t.translate.detailRows.fileSize} value={formatBytes(poster.size)} />
        <DetailRow label={t.translate.detailRows.type} value={poster.type} />
        <DetailRow label={t.translate.detailRows.resolution} value={`${poster.width} x ${poster.height}px`} />
        <DetailRow label={t.poster.format} value={poster.format} />
        <DetailRow label={t.poster.style} value={poster.style} />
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

function getDefaultPosterSessionState(t: Translation): PersistedPosterState {
  return {
    version: posterSessionStateVersion,
    restaurantName: t.poster.defaults.restaurantName,
    format: posterFormats[0],
    style: posterStyles[0],
    audience: audienceOptions[0],
    palette: paletteOptions[0],
    language: t.poster.defaults.outputLanguage,
    headline: t.poster.defaults.headline,
    offer: t.poster.defaults.offer,
    prompt: t.poster.defaults.creativeDirection,
    uploadedImages: [],
    imageSummaryOpen: true,
    results: [],
    pinnedPoster: null,
    sidebarCollapsed: false,
    chatInput: t.poster.defaults.creativeDirection,
    messages: []
  };
}

function getInitialPosterChatInput(state: PersistedPosterState, t: Translation) {
  if (state.chatInput.trim()) {
    return state.chatInput;
  }

  if (!state.results.length && !state.messages.length) {
    return state.prompt || t.poster.defaults.creativeDirection;
  }

  return "";
}

function ensurePosterSessionId() {
  const url = new URL(window.location.href);
  const existingSessionId = url.searchParams.get(posterSessionQueryParam);

  if (existingSessionId) {
    writeActivePosterSessionId(existingSessionId);
    return existingSessionId;
  }

  const nextSessionId = readActivePosterSessionId() ?? createPosterSessionId();
  url.searchParams.set(posterSessionQueryParam, nextSessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  writeActivePosterSessionId(nextSessionId);
  return nextSessionId;
}

function createPosterSessionId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function replacePosterSessionUrl(sessionId: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(posterSessionQueryParam, sessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function readActivePosterSessionId() {
  return readStoredPosterSessionId(window.sessionStorage, posterTabSessionStorageKey) ?? readStoredPosterSessionId(window.localStorage, posterActiveSessionStorageKey);
}

function readStoredPosterSessionId(storage: Storage, key: string) {
  try {
    const storedSessionId = storage.getItem(key);
    return storedSessionId || null;
  } catch {
    return null;
  }
}

function writeActivePosterSessionId(nextSessionId: string) {
  try {
    window.sessionStorage.setItem(posterTabSessionStorageKey, nextSessionId);
  } catch {
    // The URL remains the source of truth when storage is unavailable.
  }

  try {
    window.localStorage.setItem(posterActiveSessionStorageKey, nextSessionId);
  } catch {
    // A full localStorage should not break the workspace.
  }
}

function getPosterSessionStorageKey(nextSessionId: string) {
  return `${posterSessionStoragePrefix}${nextSessionId}`;
}

function readPosterSessionState(nextSessionId: string, t: Translation) {
  try {
    const rawState = window.localStorage.getItem(getPosterSessionStorageKey(nextSessionId));

    if (!rawState) {
      return null;
    }

    return normalizePosterSessionState(JSON.parse(rawState), t);
  } catch {
    return null;
  }
}

function writePosterSessionState(nextSessionId: string, state: PersistedPosterState) {
  try {
    writeActivePosterSessionId(nextSessionId);
    window.localStorage.setItem(getPosterSessionStorageKey(nextSessionId), JSON.stringify(state));
  } catch {
    // A full localStorage should not break the workspace.
  }
}

function readPosterSessionIndex() {
  try {
    const rawIndex = window.localStorage.getItem(posterSessionIndexStorageKey);

    if (!rawIndex) {
      return [];
    }

    return normalizePosterSessionIndex(JSON.parse(rawIndex)).sessions;
  } catch {
    return [];
  }
}

function writePosterSessionIndex(sessions: PosterSessionSummary[]) {
  const index: PersistedPosterSessionIndex = {
    version: posterSessionStateVersion,
    sessions
  };

  try {
    window.localStorage.setItem(posterSessionIndexStorageKey, JSON.stringify(index));
  } catch {
    // Session switching can still work through the active URL.
  }
}

function normalizePosterSessionIndex(value: unknown): PersistedPosterSessionIndex {
  if (!isRecord(value) || value.version !== posterSessionStateVersion || !Array.isArray(value.sessions)) {
    return { version: posterSessionStateVersion, sessions: [] };
  }

  return {
    version: posterSessionStateVersion,
    sessions: value.sessions.flatMap((session): PosterSessionSummary[] => {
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

function ensurePosterSessionSummary(sessions: PosterSessionSummary[], summary: PosterSessionSummary) {
  if (sessions.some((session) => session.id === summary.id)) {
    return sessions;
  }

  return upsertPosterSessionSummary(sessions, summary);
}

function upsertPosterSessionSummary(sessions: PosterSessionSummary[], summary: PosterSessionSummary) {
  return [
    summary,
    ...sessions.filter((session) => session.id !== summary.id)
  ]
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .slice(0, 24);
}

function buildPosterSessionName(uploadedImages: UploadedImage[], format: string, t: Translation) {
  const imagePart = truncateText(getUploadedImageSessionTitle(uploadedImages, t.poster.untitledSession), 22);
  const formatPart = truncateText(getPosterFormatLabel(format, t), 18);

  return truncateText(`${imagePart} · ${formatPart}`, sessionNameMaxLength);
}

function normalizePosterSessionState(value: unknown, t: Translation): PersistedPosterState | null {
  if (!isRecord(value) || value.version !== posterSessionStateVersion) {
    return null;
  }

  const fallback = getDefaultPosterSessionState(t);

  return {
    version: posterSessionStateVersion,
    restaurantName: readString(value.restaurantName, fallback.restaurantName),
    format: readString(value.format, fallback.format),
    style: readString(value.style, fallback.style),
    audience: readString(value.audience, fallback.audience),
    palette: readString(value.palette, fallback.palette),
    language: readString(value.language, fallback.language),
    headline: readString(value.headline, fallback.headline),
    offer: readString(value.offer, fallback.offer),
    prompt: readString(value.prompt, fallback.prompt),
    uploadedImages: readUploadedImages(value.uploadedImages, value.uploadedFile),
    imageSummaryOpen: readBoolean(value.imageSummaryOpen, true),
    results: readPosterResults(value.results),
    pinnedPoster: readPosterResult(value.pinnedPoster),
    sidebarCollapsed: readBoolean(value.sidebarCollapsed, false),
    chatInput: readString(value.chatInput, ""),
    messages: readChatMessages(value.messages)
  };
}

function getPosterFormatLabel(format: string, t: Translation) {
  return t.poster.options.formats[format as keyof typeof t.poster.options.formats] ?? format;
}

function isPosterDefaultValue(value: string, key: keyof Translation["poster"]["defaults"]) {
  const trimmedValue = value.trim();
  return (
    Object.values(translations).some((translation) => translation.poster.defaults[key] === trimmedValue) ||
    (legacyPosterDefaultValues[key]?.includes(trimmedValue) ?? false)
  );
}

function readPosterResults(value: unknown): PosterResult[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): PosterResult[] => {
    const poster = readPosterResult(item);
    return poster ? [poster] : [];
  });
}

function readPosterResult(value: unknown): PosterResult | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.format !== "string" ||
    typeof value.style !== "string" ||
    typeof value.headline !== "string" ||
    typeof value.subcopy !== "string" ||
    typeof value.prompt !== "string" ||
    typeof value.imageUrl !== "string" ||
    typeof value.palette !== "string" ||
    typeof value.name !== "string" ||
    typeof value.size !== "number" ||
    typeof value.type !== "string" ||
    typeof value.width !== "number" ||
    typeof value.height !== "number"
  ) {
    return null;
  }

  return {
    id: value.id,
    title: value.title,
    format: value.format,
    style: value.style,
    headline: value.headline,
    subcopy: value.subcopy,
    prompt: value.prompt,
    imageUrl: value.imageUrl,
    palette: value.palette,
    name: value.name,
    size: value.size,
    type: value.type,
    width: value.width,
    height: value.height,
    review: readPosterReview(value.review),
    rejected: typeof value.rejected === "boolean" ? value.rejected : false
  };
}

function readPosterReview(value: unknown): PosterReview | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const v = value as Record<string, unknown>;
  const meets =
    typeof v.meetsRequirements === "boolean" ? v.meetsRequirements : null;
  const issues = Array.isArray(v.issues)
    ? v.issues.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const i = item as Record<string, unknown>;
        return [
          {
            category: typeof i.category === "string" ? i.category : "",
            detail: typeof i.detail === "string" ? i.detail : "",
            severity: typeof i.severity === "string" ? i.severity : ""
          }
        ];
      })
    : [];
  return {
    meetsRequirements: meets,
    issues,
    summary: typeof v.summary === "string" ? v.summary : "",
    error: typeof v.error === "string" ? v.error : undefined
  };
}

function readChatMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): ChatMessage[] => {
    if (!isRecord(item) || typeof item.id !== "string") {
      return [];
    }

    if (item.role === "user" && typeof item.text === "string") {
      return [{ id: item.id, role: item.role, text: item.text }];
    }

    if (item.role === "agent") {
      const imageIds = readStringArray(item.resultIds, []);
      const text = typeof item.text === "string" ? item.text : undefined;

      if (!imageIds.length && !text) {
        return [];
      }

      return [{ id: item.id, role: item.role, resultIds: imageIds, text }];
    }

    return [];
  });
}

function readString(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

function readStringArray(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return value.filter((item): item is string => typeof item === "string");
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

function formatBytes(bytes: number) {
  if (bytes === 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** unitIndex;
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
