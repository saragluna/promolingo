"use client";

import {
  Archive,
  Copy,
  Download,
  Languages,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Send,
  SquarePen,
  X
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { fetchMenuLanguages, MenuLanguage, translateMenu, MenuTranslationResponse } from "../api-client";
import { copyImageToClipboard, downloadImageFile, getImageActionClass, getImageActionId, ImageActionKind } from "../image-actions";
import { Translation, translations, useI18n } from "../i18n";
import { getLocaleLanguageCode, Locale } from "../i18n-config";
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
  imageIds?: string[];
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
  uploadedFile?: string;
  uploadedImages: UploadedImage[];
  imageSummaryOpen: boolean;
  generatedImages: GeneratedImage[];
  pinnedImage: GeneratedImage | null;
  sidebarCollapsed: boolean;
  chatInput: string;
  messages: ChatMessage[];
};

type TranslateSessionSummary = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

type PersistedTranslateSessionIndex = {
  version: 1;
  sessions: TranslateSessionSummary[];
};

type TargetLanguageOption = {
  code: string;
  id: string;
};

const languageOptions: TargetLanguageOption[] = [
  { id: "Chinese", code: "zh" },
  { id: "English", code: "en" },
  { id: "Japanese", code: "ja" },
  { id: "Korean", code: "ko" },
  { id: "Spanish", code: "es" },
  { id: "French", code: "fr" },
  { id: "German", code: "de" },
  { id: "Italian", code: "it" },
  { id: "Portuguese", code: "pt" },
  { id: "Arabic", code: "ar" },
  { id: "Thai", code: "th" },
  { id: "Vietnamese", code: "vi" },
  { id: "Indonesian", code: "id" }
];
const customLanguageOption = "Custom language";
const maxTargetLanguages = 10;
const translateSessionQueryParam = "session";
const translateSessionStateVersion = 1;
const translateSessionStoragePrefix = "promolingo:translate-session:";
const translateSessionIndexStorageKey = "promolingo:translate-session-index";
const translateActiveSessionStorageKey = "promolingo:translate-active-session";
const translateTabSessionStorageKey = "promolingo:translate-tab-session";
const translateUploadedFileScope = "translate";
const sessionNameMaxLength = 42;
const defaultTranslationPromptEn = translations.en.translate.defaultPrompt;
const defaultTranslationPrompts = Object.values(translations).map((translation) => translation.translate.defaultPrompt);
export default function TranslatePage() {
  const { locale, t } = useI18n();
  const targetLanguageOptions = getTargetLanguageOptions(locale);
  const [targetLanguages, setTargetLanguages] = useState<string[]>(() => [getDefaultTargetLanguage(locale)]);
  const [customTargetLanguage, setCustomTargetLanguage] = useState("");
  const [prompt, setPrompt] = useState(() => t.translate.defaultPrompt);
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [imageSummaryOpen, setImageSummaryOpen] = useState(true);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [pinnedImage, setPinnedImage] = useState<GeneratedImage | null>(null);
  const [serverLanguageOptions, setServerLanguageOptions] = useState<MenuLanguage[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [clickedActionId, setClickedActionId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [sessionSummaries, setSessionSummaries] = useState<TranslateSessionSummary[]>([]);
  const [sessionsExpanded, setSessionsExpanded] = useState(false);
  const [relativeTimeNow, setRelativeTimeNow] = useState(() => Date.now());
  const sessionBarRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const hasRestoredSessionRef = useRef(false);
  const uploadRestoreRequestRef = useRef(0);

  useEffect(() => {
    let active = true;

    fetchMenuLanguages()
      .then((languages) => {
        if (active) {
          setServerLanguageOptions(languages);
        }
      })
      .catch(() => {
        // The static language picker remains usable when the backend is unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const nextSessionId = ensureTranslateSessionId();
    const persistedState = readTranslateSessionState(nextSessionId);
    const initialState = persistedState ?? getDefaultTranslateSessionState(locale, t);
    applyTranslateSessionState(initialState);
    restoreUploadedFilesForSession(nextSessionId, initialState.uploadedImages);

    const sessionName = buildTranslateSessionName(initialState.uploadedImages, resolveSessionTargetLanguages(initialState.targetLanguages, initialState.customTargetLanguage, locale), locale, t);
    const nextSessionSummaries = ensureTranslateSessionSummary(readTranslateSessionIndex(), {
      id: nextSessionId,
      name: sessionName,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });

    setSessionSummaries(nextSessionSummaries);
    writeTranslateSessionIndex(nextSessionSummaries);
    setSessionId(nextSessionId);
    hasRestoredSessionRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId || !hasRestoredSessionRef.current) {
      return;
    }

    const nextState = {
      version: translateSessionStateVersion,
      targetLanguages,
      customTargetLanguage,
      prompt,
      uploadedImages,
      imageSummaryOpen,
      generatedImages,
      pinnedImage,
      sidebarCollapsed,
      chatInput,
      messages
    } satisfies PersistedTranslateState;
    const sessionTargetLanguages = resolveSessionTargetLanguages(targetLanguages, customTargetLanguage, locale);
    const sessionName = buildTranslateSessionName(uploadedImages, sessionTargetLanguages, locale, t);
    writeTranslateSessionState(sessionId, nextState);
    setSessionSummaries((current) => {
      const currentSession = current.find((session) => session.id === sessionId);
      const nextSessionSummaries = upsertTranslateSessionSummary(current, {
        id: sessionId,
        name: sessionName,
        createdAt: currentSession?.createdAt ?? Date.now(),
        updatedAt: Date.now()
      });

      writeTranslateSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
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
    locale,
    t,
    targetLanguages,
    uploadedImages
  ]);

  useEffect(() => {
    setPrompt((current) => (isDefaultTranslationPrompt(current) ? t.translate.defaultPrompt : current));
    setChatInput((current) => {
      if (generatedImages.length || messages.length) {
        return current;
      }

      return !current.trim() || isDefaultTranslationPrompt(current) ? t.translate.defaultPrompt : current;
    });
  }, [generatedImages.length, messages.length, t.translate.defaultPrompt]);

  useEffect(() => {
    setTargetLanguages((current) => reconcileTargetLanguages(current, locale));
  }, [locale]);

  useEffect(() => {
    if (!hasRestoredSessionRef.current) {
      return;
    }

    setSessionSummaries((current) => {
      const nextSessionSummaries = current.map((session) => {
        const state = readTranslateSessionState(session.id);

        if (!state) {
          return session;
        }

        return {
          ...session,
          name: buildTranslateSessionName(
            state.uploadedImages,
            resolveSessionTargetLanguages(state.targetLanguages, state.customTargetLanguage, locale),
            locale,
            t
          )
        };
      });

      writeTranslateSessionIndex(nextSessionSummaries);
      return nextSessionSummaries;
    });
  }, [locale, t]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setRelativeTimeNow(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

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

  const isCustomLanguageSelected = targetLanguages.includes(customLanguageOption);
  const visibleTargetLanguageIds = targetLanguageOptions.map((option) => option.id);
  const standardTargetLanguages = targetLanguages.filter((language) => language !== customLanguageOption && visibleTargetLanguageIds.includes(language));
  const customTargetLanguageList = customTargetLanguage
    .split(/[,，]/)
    .map((language) => language.trim())
    .filter(Boolean);
  const resolvedTargetLanguages = standardTargetLanguages.concat(isCustomLanguageSelected ? customTargetLanguageList : []);
  const customTargetLanguageMissing = isCustomLanguageSelected && customTargetLanguageList.length === 0;
  const targetLanguageLimitExceeded = resolvedTargetLanguages.length > maxTargetLanguages;
  const customTargetLanguageInvalid = customTargetLanguageMissing || targetLanguageLimitExceeded;
  const customTargetLanguageError = targetLanguageLimitExceeded
    ? t.translate.targetLimitError(resolvedTargetLanguages.length, resolvedTargetLanguages.length - maxTargetLanguages, maxTargetLanguages)
    : t.translate.customMissingError;
  const canGenerateTranslation = uploadedImages.length > 0 && uploadedFiles.length > 0 && resolvedTargetLanguages.length > 0 && !customTargetLanguageMissing && !targetLanguageLimitExceeded;
  const currentSessionSummary = sessionSummaries.find((session) => session.id === sessionId);
  const currentSessionName = currentSessionSummary?.name ?? buildTranslateSessionName(uploadedImages, resolvedTargetLanguages, locale, t);

  function applyTranslateSessionState(state: PersistedTranslateState) {
    setTargetLanguages(state.targetLanguages);
    setCustomTargetLanguage(state.customTargetLanguage);
    setPrompt(state.prompt);
    setUploadedImages(state.uploadedImages);
    uploadRestoreRequestRef.current += 1;
    setUploadedFiles([]);
    setImageSummaryOpen(state.imageSummaryOpen);
    setGeneratedImages(state.generatedImages);
    setPinnedImage(state.pinnedImage);
    setSidebarCollapsed(state.sidebarCollapsed);
    setChatInput(getInitialTranslateChatInput(state, t));
    setMessages(state.messages);
    setError("");
  }

  function restoreUploadedFilesForSession(nextSessionId: string, nextUploadedImages: UploadedImage[]) {
    const requestId = uploadRestoreRequestRef.current + 1;
    uploadRestoreRequestRef.current = requestId;
    setUploadedFiles([]);

    void readSessionUploadedFiles(translateUploadedFileScope, nextSessionId, nextUploadedImages)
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

    void writeSessionUploadedFiles(translateUploadedFileScope, sessionId, nextFiles);
  }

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

  async function generateTranslation() {
    const message = chatInput.trim();
    if (!canGenerateTranslation || !message || isGenerating || isRefining) {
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
      const nextImages = await requestTranslationImages(generatedImages.length, {
        promptOverride: message
      });

      setGeneratedImages((current) => [...current, ...nextImages]);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", imageIds: nextImages.map((image) => image.id) }
      ]);
      setPinnedImage(null);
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

  async function refineTranslation() {
    const message = chatInput.trim();
    if (!message || generatedImages.length === 0 || isGenerating || isRefining) {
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
      const nextImages = await requestTranslationImages(generatedImages.length, {
        refinement: message
      });

      setGeneratedImages((current) => [...current, ...nextImages]);
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "agent", imageIds: nextImages.map((image) => image.id) }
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

  async function requestTranslationImages(
    startIndex: number,
    { promptOverride, refinement }: { promptOverride?: string; refinement?: string } = {}
  ) {
    const response = await translateMenu({
      image: uploadedFiles[0],
      targetLanguages: getBackendTargetLanguages(resolvedTargetLanguages, serverLanguageOptions),
      prompt: promptOverride ?? prompt,
      refinement
    });

    return buildGeneratedImagesFromResponse(response, startIndex);
  }

  function buildGeneratedImagesFromResponse(response: MenuTranslationResponse, startIndex: number): GeneratedImage[] {
    return response.results.map((result, index) => ({
      id: result.storageKey || crypto.randomUUID(),
      name: getGeneratedTranslationName(result.storageKey, result.targetLanguage, startIndex + index),
      size: 0,
      type: "image/png",
      url: result.imageUrl,
      width: 900,
      height: 1125
    }));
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

  function togglePinnedImage(image: GeneratedImage) {
    if (pinnedImage?.id === image.id && imageSummaryOpen) {
      setImageSummaryOpen(false);
      return;
    }

    setPinnedImage(image);
    setImageSummaryOpen(true);
  }

  function createNewSession() {
    const nextSessionId = createTranslateSessionId();
    const nextState = getDefaultTranslateSessionState(locale, t);
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildTranslateSessionName(nextState.uploadedImages, resolveSessionTargetLanguages(nextState.targetLanguages, nextState.customTargetLanguage, locale), locale, t),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    const nextSessionSummaries = upsertTranslateSessionSummary(sessionSummaries, nextSessionSummary);

    applyTranslateSessionState(nextState);
    setSessionSummaries(nextSessionSummaries);
    writeTranslateSessionIndex(nextSessionSummaries);
    writeTranslateSessionState(nextSessionId, nextState);
    writeActiveTranslateSessionId(nextSessionId);
    replaceTranslateSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function switchSession(nextSessionId: string) {
    if (!nextSessionId || nextSessionId === sessionId) {
      return;
    }

    const persistedState = readTranslateSessionState(nextSessionId) ?? getDefaultTranslateSessionState(locale, t);
    applyTranslateSessionState(persistedState);
    restoreUploadedFilesForSession(nextSessionId, persistedState.uploadedImages);
    writeActiveTranslateSessionId(nextSessionId);
    replaceTranslateSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
    setSessionsExpanded(false);
  }

  function archiveSession(archivedSessionId: string) {
    const nextSessionSummaries = sessionSummaries.filter((session) => session.id !== archivedSessionId);
    writeTranslateSessionIndex(nextSessionSummaries);
    void deleteSessionUploadedFiles(translateUploadedFileScope, archivedSessionId);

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

    const nextSessionId = createTranslateSessionId();
    const nextState = getDefaultTranslateSessionState(locale, t);
    const nextSessionSummary = {
      id: nextSessionId,
      name: buildTranslateSessionName(nextState.uploadedImages, resolveSessionTargetLanguages(nextState.targetLanguages, nextState.customTargetLanguage, locale), locale, t),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    applyTranslateSessionState(nextState);
    setSessionSummaries([nextSessionSummary]);
    writeTranslateSessionIndex([nextSessionSummary]);
    writeTranslateSessionState(nextSessionId, nextState);
    writeActiveTranslateSessionId(nextSessionId);
    replaceTranslateSessionUrl(nextSessionId);
    setSessionId(nextSessionId);
  }

  return (
    <main
      className={
        sidebarCollapsed
          ? "app-frame workspace-page workspace-apple-ui translate-page sidebar-collapsed-page"
          : "app-frame workspace-page workspace-apple-ui translate-page"
      }
    >
      <WorkspaceHeader active="translate" />

      <section className={sidebarCollapsed ? "tool-layout translate-tool-layout sidebar-collapsed" : "tool-layout translate-tool-layout"}>
        <aside className={sidebarCollapsed ? "translation-sidebar is-collapsed" : "translation-sidebar"} aria-label={t.translate.ariaParameters}>
          {sidebarCollapsed ? (
            <button
              className="sidebar-toggle"
              type="button"
              aria-label={t.translate.expandParameters}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((current) => !current)}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <div className="translation-sidebar-body">
                <div
                  className={sessionsExpanded ? "translation-session-bar is-expanded" : "translation-session-bar"}
                  aria-label={t.translate.sessionLabel}
                  ref={sessionBarRef}
                >
                  <div className="translation-session-topline">
                    <button
                      className="session-menu-button"
                      type="button"
                      aria-label={sessionsExpanded ? t.translate.collapseParameters : t.translate.switchSession}
                      aria-expanded={sessionsExpanded}
                      onClick={() => setSessionsExpanded((current) => !current)}
                    >
                      <Menu size={19} aria-hidden="true" />
                    </button>
                    <div className="translation-session-current">
                      <span>{currentSessionName}</span>
                      {currentSessionSummary ? <small>{formatSessionTime(currentSessionSummary.createdAt, relativeTimeNow)}</small> : null}
                    </div>
                    <button className="session-new-button" type="button" onClick={createNewSession} aria-label={t.translate.newSession}>
                      <SquarePen size={17} aria-hidden="true" />
                      <span>{t.common.new}</span>
                    </button>
                  </div>
                  {sessionsExpanded ? (
                    <div className="translation-session-list" role="listbox" aria-label={t.translate.switchSession}>
                      {sessionSummaries.map((session) => (
                        <div className={session.id === sessionId ? "translation-session-item is-active" : "translation-session-item"} key={session.id}>
                          <button className="translation-session-switch" type="button" onClick={() => switchSession(session.id)}>
                            <span>{session.name}</span>
                            <small>{formatSessionTime(session.createdAt, relativeTimeNow)}</small>
                          </button>
                          <button
                            className="session-archive-button"
                            type="button"
                            aria-label={`${t.translate.archiveSession}: ${session.name}`}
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
                    <h2>{t.translate.setupTitle}</h2>
                    <button
                      className="sidebar-toggle"
                      type="button"
                      aria-label={t.translate.collapseParameters}
                      aria-expanded={!sidebarCollapsed}
                      onClick={() => setSidebarCollapsed((current) => !current)}
                    >
                      <PanelLeftClose size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <p>{t.translate.setupDescription}</p>
                </div>

                <div className="parameter-field">
                  <span className="field-title">{t.translate.menuImage}</span>
                  <div className={uploadedImages.length ? "upload-control has-uploaded-file" : "upload-control"}>
                    <button className="upload-inline upload-button upload-add-button" type="button" onClick={() => uploadInputRef.current?.click()}>
                      <span>{t.translate.uploadImage}</span>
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
                              aria-label={`${t.translate.removeUploadedImage}: ${image.name}`}
                              onClick={() => removeUploadedImage(index)}
                            >
                              <X size={12} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <p className="field-helper">{t.translate.uploadHelp}</p>
                </div>

                <div className="parameter-field">
                  <span className="field-title">{t.translate.targetLanguage}</span>
                  <div className="language-picker" aria-label={t.translate.targetLanguagesAria}>
                    {[...targetLanguageOptions.map((option) => option.id), customLanguageOption].map((language) => (
                      <button
                        className={targetLanguages.includes(language) ? "language-option is-selected" : "language-option"}
                        type="button"
                        key={language}
                        aria-pressed={targetLanguages.includes(language)}
                        disabled={!targetLanguages.includes(language) && resolvedTargetLanguages.length >= maxTargetLanguages}
                        onClick={() => toggleTargetLanguage(language)}
                      >
                        {getTargetLanguageLabel(language, locale, t)}
                      </button>
                    ))}
                  </div>
                  <span className={targetLanguageLimitExceeded ? "field-helper field-error" : "field-helper"}>
                    {t.translate.targetLimit(maxTargetLanguages, resolvedTargetLanguages.length)}
                  </span>
                </div>

                {isCustomLanguageSelected ? (
                  <label className="parameter-field">
                    <span className="field-title">{t.translate.customTargetLanguage}</span>
                    <input
                      className={customTargetLanguageInvalid ? "is-invalid" : undefined}
                      value={customTargetLanguage}
                      onChange={(event) => setCustomTargetLanguage(event.target.value)}
                      placeholder={t.translate.customPlaceholder}
                      aria-invalid={customTargetLanguageInvalid}
                    />
                    <span className={customTargetLanguageInvalid ? "field-helper field-error" : "field-helper"}>
                      {customTargetLanguageInvalid
                        ? customTargetLanguageError
                        : t.translate.customHelp}
                    </span>
                  </label>
                ) : null}

                {error ? (
                  <p className="field-helper field-error" role="alert">
                    {t.common.generationFailed}: {error}
                  </p>
                ) : null}

                <div className="translation-sidebar-footer">
                  <p className="sidebar-chat-hint">
                    <strong>{t.translate.generate}</strong>
                    <span>{t.translate.sidebarChatHint}</span>
                  </p>
                </div>
            </div>
          )}
        </aside>

        <section
          className={pinnedImage && imageSummaryOpen ? "conversation-shell has-image-summary is-summary-open" : "conversation-shell"}
          aria-label={t.translate.ariaConversation}
        >
          {pinnedImage ? (
            <button
              className="image-summary-toggle"
              type="button"
              aria-label={imageSummaryOpen ? t.translate.hideDetails : t.translate.showDetails}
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
            onSend={generatedImages.length ? refineTranslation : generateTranslation}
            disabled={!generatedImages.length && !canGenerateTranslation}
            isLocked={isGenerating}
            isSending={isRefining}
            generatedImages={generatedImages}
            onPinImage={togglePinnedImage}
            copiedId={copiedId}
            clickedActionId={clickedActionId}
            onCopy={copyImage}
            onDownload={downloadImage}
            t={t}
          />
          {pinnedImage && imageSummaryOpen ? <ImageSummaryPanel image={pinnedImage} t={t} /> : null}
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

function ChatWorkspace({
  messages,
  value,
  onChange,
  onSend,
  disabled,
  isLocked,
  isSending,
  generatedImages,
  onPinImage,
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
  generatedImages: GeneratedImage[];
  onPinImage: (image: GeneratedImage) => void;
  copiedId: string;
  clickedActionId: string;
  onCopy: (imageUrl: string, id: string) => Promise<void>;
  onDownload: (imageUrl: string, fileName: string, id: string) => Promise<void>;
  t: Translation;
}) {
  const outputRefs = useRef<Record<string, HTMLElement | null>>({});
  const threadRef = useRef<HTMLDivElement | null>(null);
  const imageLookup = new Map(generatedImages.map((image) => [image.id, image]));
  const hasAgentImageMessages = messages.some((message) => message.role === "agent" && message.imageIds?.some((imageId) => imageLookup.has(imageId)));
  const threadMessages: ChatMessage[] = hasAgentImageMessages || !generatedImages.length
    ? messages
    : [
      { id: "legacy-generated-images", role: "agent", imageIds: generatedImages.map((image) => image.id) },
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
      {generatedImages.length ? <OutputNavigator outputs={generatedImages} onJump={jumpToOutput} t={t} /> : null}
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

          const messageImages = (message.imageIds ?? [])
            .map((imageId) => imageLookup.get(imageId))
            .filter((image): image is GeneratedImage => Boolean(image));

          if (messageImages.length) {
            return (
              <div className="conversation-row agent generated-image-row" key={message.id}>
                <div className="chat-avatar">P</div>
                <div className="generated-image-stack">
                  {messageImages.map((image) => (
                    <GeneratedTranslationImageCard
                      clickedActionId={clickedActionId}
                      copiedId={copiedId}
                      image={image}
                      key={image.id}
                      onCopy={onCopy}
                      onDownload={onDownload}
                      onPinImage={onPinImage}
                      outputRef={(node) => {
                        outputRefs.current[image.id] = node;
                      }}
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

        {!generatedImages.length ? (
          <div className="conversation-empty">
            <Languages size={24} aria-hidden="true" />
            <h3>{t.translate.noImageTitle}</h3>
            <p>{t.translate.noImageText}</p>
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
          placeholder={disabled ? t.translate.composerBeforeGenerate : t.translate.composerReady}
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

function GeneratedTranslationImageCard({
  clickedActionId,
  copiedId,
  image,
  onCopy,
  onDownload,
  onPinImage,
  outputRef,
  t
}: {
  clickedActionId: string;
  copiedId: string;
  image: GeneratedImage;
  onCopy: (imageUrl: string, id: string) => Promise<void>;
  onDownload: (imageUrl: string, fileName: string, id: string) => Promise<void>;
  onPinImage: (image: GeneratedImage) => void;
  outputRef: (node: HTMLElement | null) => void;
  t: Translation;
}) {
  const copyActionId = getImageActionId(image.id, "copy");
  const downloadActionId = getImageActionId(image.id, "download");

  return (
    <article
      className="generated-image-message"
      id={`output-${image.id}`}
      ref={outputRef}
    >
      <div className="generated-image-card">
        <button className="generated-image-open" type="button" onClick={() => onPinImage(image)} aria-label={t.translate.pinImage(image.name)}>
          <img src={image.url} alt="" />
        </button>
        <div className="generated-image-actions">
          <button className={getImageActionClass(clickedActionId === copyActionId)} type="button" onClick={() => onCopy(image.url, image.id)} aria-label={t.translate.copyImage(image.name)}>
            <Copy size={14} aria-hidden="true" />
            <span className="sr-only">{copiedId === image.id ? t.common.copied : t.common.copy}</span>
          </button>
          <button className={getImageActionClass(clickedActionId === downloadActionId)} type="button" onClick={() => onDownload(image.url, image.name, image.id)} aria-label={t.translate.downloadImage(image.name)}>
            <Download size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

function OutputNavigator({ outputs, onJump, t }: { outputs: GeneratedImage[]; onJump: (id: string) => void; t: Translation }) {
  return (
    <nav className="output-navigator" aria-label={t.translate.outputNavigation}>
      <div className="output-navigator-track">
        {outputs.map((output, index) => (
          <button
            className="output-navigator-item"
            type="button"
            key={output.id}
            style={{ aspectRatio: `${output.width} / ${output.height}` }}
            onClick={() => onJump(output.id)}
            aria-label={t.translate.goToOutput(index + 1)}
          >
            <img src={output.url} alt="" />
          </button>
        ))}
      </div>
    </nav>
  );
}

function ImageSummaryPanel({ image, t }: { image: GeneratedImage; t: Translation }) {
  return (
    <aside className="image-summary-panel" aria-label={t.translate.detailsLabel}>
      <div className="image-summary-header">
        <div>
          <p className="eyebrow">{t.translate.pinnedImage}</p>
          <h2>{t.translate.imageDetails}</h2>
        </div>
      </div>

      <div className="image-detail-list">
        <DetailRow label={t.translate.detailRows.fileName} value={image.name} />
        <DetailRow label={t.translate.detailRows.fileSize} value={formatBytes(image.size)} />
        <DetailRow label={t.translate.detailRows.type} value={image.type} />
        <DetailRow label={t.translate.detailRows.resolution} value={`${image.width} x ${image.height}px`} />
        <DetailRow label={t.translate.detailRows.width} value={`${image.width}px`} />
        <DetailRow label={t.translate.detailRows.height} value={`${image.height}px`} />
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

function getTargetLanguageLabel(language: string, locale: Locale, t: Translation) {
  if (language === customLanguageOption) {
    return t.translate.customLanguage;
  }

  const languageOption = languageOptions.find((option) => option.id === language);

  if (!languageOption) {
    return language;
  }

  return getLocalizedLanguageName(languageOption.code, locale) ?? languageOption.id;
}

function getBackendTargetLanguages(targetLanguages: string[], serverLanguageOptions: MenuLanguage[]) {
  return targetLanguages.map((language) => getBackendTargetLanguage(language, serverLanguageOptions));
}

function getBackendTargetLanguage(language: string, serverLanguageOptions: MenuLanguage[]) {
  const standardLanguageOption = languageOptions.find((option) => option.id === language);

  if (standardLanguageOption) {
    return standardLanguageOption.code;
  }

  const normalizedLanguage = language.trim().toLowerCase();
  const matchedServerLanguage = serverLanguageOptions.find((option) => (
    option.code.toLowerCase() === normalizedLanguage ||
    option.name.toLowerCase() === normalizedLanguage
  ));

  return matchedServerLanguage?.code ?? language;
}

function getGeneratedTranslationName(storageKey: string | undefined, targetLanguage: string, imageIndex: number) {
  const storageFileName = storageKey?.split(/[\\/]/).filter(Boolean).pop();

  if (storageFileName) {
    return storageFileName;
  }

  return `translated-menu-${targetLanguage || imageIndex + 1}.png`;
}

function getTargetLanguageOptions(locale: Locale) {
  const currentLanguageCode = getLocaleLanguageCode(locale);
  return languageOptions.filter((language) => language.code !== currentLanguageCode);
}

function getDefaultTargetLanguage(locale: Locale) {
  return getTargetLanguageOptions(locale)[0]?.id ?? customLanguageOption;
}

function reconcileTargetLanguages(targetLanguages: string[], locale: Locale) {
  const visibleTargetLanguageIds = getTargetLanguageOptions(locale).map((option) => option.id);
  const nextTargetLanguages = targetLanguages.filter((language) => language === customLanguageOption || visibleTargetLanguageIds.includes(language));

  return nextTargetLanguages.length ? nextTargetLanguages : [getDefaultTargetLanguage(locale)];
}

function getLocalizedLanguageName(languageCode: string, locale: Locale) {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(languageCode);
  } catch {
    return null;
  }
}

function isDefaultTranslationPrompt(value: string) {
  return defaultTranslationPrompts.includes(value);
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

function replaceTranslateSessionUrl(sessionId: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(translateSessionQueryParam, sessionId);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function getDefaultTranslateSessionState(locale: Locale, t: Translation): PersistedTranslateState {
  return {
    version: translateSessionStateVersion,
    targetLanguages: [getDefaultTargetLanguage(locale)],
    customTargetLanguage: "",
    prompt: t.translate.defaultPrompt,
    uploadedImages: [],
    imageSummaryOpen: true,
    generatedImages: [],
    pinnedImage: null,
    sidebarCollapsed: false,
    chatInput: t.translate.defaultPrompt,
    messages: []
  };
}

function getInitialTranslateChatInput(state: PersistedTranslateState, t: Translation) {
  if (state.chatInput.trim()) {
    return state.chatInput;
  }

  if (!state.generatedImages.length && !state.messages.length) {
    return state.prompt || t.translate.defaultPrompt;
  }

  return "";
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

function readTranslateSessionIndex() {
  try {
    const rawIndex = window.localStorage.getItem(translateSessionIndexStorageKey);

    if (!rawIndex) {
      return [];
    }

    return normalizeTranslateSessionIndex(JSON.parse(rawIndex)).sessions;
  } catch {
    return [];
  }
}

function writeTranslateSessionIndex(sessions: TranslateSessionSummary[]) {
  const index: PersistedTranslateSessionIndex = {
    version: translateSessionStateVersion,
    sessions
  };

  try {
    window.localStorage.setItem(translateSessionIndexStorageKey, JSON.stringify(index));
  } catch {
    // Session switching can still work through the active URL when storage is unavailable.
  }
}

function normalizeTranslateSessionIndex(value: unknown): PersistedTranslateSessionIndex {
  if (!isRecord(value) || value.version !== translateSessionStateVersion || !Array.isArray(value.sessions)) {
    return { version: translateSessionStateVersion, sessions: [] };
  }

  return {
    version: translateSessionStateVersion,
    sessions: value.sessions.flatMap((session): TranslateSessionSummary[] => {
      if (!isRecord(session) || typeof session.id !== "string" || typeof session.name !== "string" || typeof session.updatedAt !== "number") {
        return [];
      }

      const createdAt = typeof session.createdAt === "number" ? session.createdAt : session.updatedAt;

      return [{
        id: session.id,
        name: session.name,
        createdAt,
        updatedAt: session.updatedAt
      }];
    })
  };
}

function ensureTranslateSessionSummary(sessions: TranslateSessionSummary[], summary: TranslateSessionSummary) {
  if (sessions.some((session) => session.id === summary.id)) {
    return sessions;
  }

  return upsertTranslateSessionSummary(sessions, summary);
}

function upsertTranslateSessionSummary(sessions: TranslateSessionSummary[], summary: TranslateSessionSummary) {
  return [
    summary,
    ...sessions.filter((session) => session.id !== summary.id)
  ]
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .slice(0, 24);
}

function buildTranslateSessionName(uploadedImages: UploadedImage[], targetLanguages: string[], locale: Locale, t: Translation) {
  const imagePart = truncateText(getUploadedImageSessionTitle(uploadedImages, t.translate.untitledSession), 22);
  const languagePart = truncateText(
    targetLanguages.length
      ? targetLanguages.map((language) => getTargetLanguageLabel(language, locale, t)).join(", ")
      : t.translate.targetLanguage,
    18
  );

  return truncateText(`${imagePart} · ${languagePart}`, sessionNameMaxLength);
}

function resolveSessionTargetLanguages(targetLanguages: string[], customTargetLanguage: string, locale: Locale) {
  const visibleTargetLanguageIds = getTargetLanguageOptions(locale).map((option) => option.id);
  const standardTargetLanguages = targetLanguages.filter((language) => language !== customLanguageOption && visibleTargetLanguageIds.includes(language));
  const customTargetLanguages = targetLanguages.includes(customLanguageOption)
    ? customTargetLanguage
      .split(/[,，]/)
      .map((language) => language.trim())
      .filter(Boolean)
    : [];

  return standardTargetLanguages.concat(customTargetLanguages);
}

function truncateText(value: string, maxLength: number) {
  const characters = Array.from(value.trim());

  if (characters.length <= maxLength) {
    return value.trim();
  }

  return `${characters.slice(0, Math.max(0, maxLength - 1)).join("")}…`;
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

function normalizeTranslateSessionState(value: unknown): PersistedTranslateState | null {
  if (!isRecord(value) || value.version !== translateSessionStateVersion) {
    return null;
  }

  return {
    version: translateSessionStateVersion,
    targetLanguages: readStringArray(value.targetLanguages, [getDefaultTargetLanguage("en")]),
    customTargetLanguage: readString(value.customTargetLanguage, ""),
    prompt: readString(value.prompt, defaultTranslationPromptEn),
    uploadedImages: readUploadedImages(value.uploadedImages, value.uploadedFile),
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
    if (!isRecord(item) || typeof item.id !== "string") {
      return [];
    }

    if (item.role === "user" && typeof item.text === "string") {
      return [{ id: item.id, role: item.role, text: item.text }];
    }

    if (item.role === "agent") {
      const imageIds = readStringArray(item.imageIds, []);
      const text = typeof item.text === "string" ? item.text : undefined;

      if (!imageIds.length && !text) {
        return [];
      }

      return [{ id: item.id, role: item.role, imageIds, text }];
    }

    return [];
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
