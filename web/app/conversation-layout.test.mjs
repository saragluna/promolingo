import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8");
const imageActions = readFileSync(join(process.cwd(), "app", "image-actions.ts"), "utf8");
const apiClient = readFileSync(join(process.cwd(), "app", "api-client.ts"), "utf8");
const posterPage = readFileSync(join(process.cwd(), "app", "poster", "page.tsx"), "utf8");
const sharePage = readFileSync(join(process.cwd(), "app", "share", "page.tsx"), "utf8");
const translatePage = readFileSync(join(process.cwd(), "app", "translate", "page.tsx"), "utf8");

function ruleFor(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{(?<body>[\\s\\S]*?)\\n\\}`));

  assert.ok(match?.groups?.body, `Missing CSS rule for ${selector}`);
  return match.groups.body;
}

describe("conversation layout CSS", () => {
  test("applies one Apple-inspired visual system across all workspaces", () => {
    [translatePage, posterPage, sharePage].forEach((page) => {
      assert.match(page, /workspace-page workspace-apple-ui translate-page/);
    });

    assert.match(posterPage, /workspace-apple-ui translate-page poster-page/);
    assert.match(sharePage, /workspace-apple-ui translate-page share-page/);
    assert.doesNotMatch(sharePage, /workspace-apple-ui translate-page poster-page/);
    assert.match(ruleFor(".workspace-apple-ui"), /--workspace-accent:\s*#0071e3;/);
    assert.match(ruleFor(".workspace-apple-ui"), /font-family:[\s\S]*-apple-system/);
    assert.match(css, /\.workspace-apple-ui \.conversation-shell\s*\{/);
    assert.match(css, /\.workspace-apple-ui \.translation-sidebar\s*\{/);
    assert.match(css, /\.workspace-apple-ui \.conversation-composer textarea\s*\{/);
    assert.match(css, /@media \(max-width: 920px\)[\s\S]*\.workspace-apple-ui \.conversation-shell\s*\{[\s\S]*--conversation-lane-width:\s*100%;/);
  });

  test("keeps the chat lane width stable when the image summary is open", () => {
    assert.match(ruleFor(".conversation-shell"), /--conversation-lane-max-width:\s*720px;/);
    assert.match(ruleFor(".conversation-shell"), /--conversation-lane-width:\s*min\(/);
    assert.match(ruleFor(".conversation-shell"), /--conversation-summary-edge-offset:\s*14px;/);
    assert.match(ruleFor(".conversation-shell"), /--conversation-summary-width:\s*280px;/);
    assert.match(ruleFor(".conversation-shell"), /--conversation-scrollbar-gutter:\s*15px;/);
    assert.match(ruleFor(".conversation-shell"), /--conversation-summary-space:\s*calc\(/);
    assert.match(ruleFor(".conversation-shell.is-summary-open"), /--conversation-lane-shift:\s*calc\(var\(--conversation-summary-space\) \/ -2\);/);
    assert.doesNotMatch(css, /padding-right:\s*calc\(348px \+ clamp/);
    assert.doesNotMatch(css, /right:\s*calc\(348px \+ clamp/);
  });

  test("aligns generated outputs, messages, and the composer to the same moving lane", () => {
    assert.match(ruleFor(".conversation-row"), /max-width:\s*var\(--conversation-lane-width\);/);
    assert.match(ruleFor(".conversation-row"), /transform:\s*translateX\(var\(--conversation-lane-shift\)\);/);
    assert.match(ruleFor(".generated-image-stack"), /max-width:\s*min\(420px, calc\(100% - 40px\)\);/);
    assert.doesNotMatch(ruleFor(".generated-image-stack"), /transform:/);
    assert.match(ruleFor(".conversation-composer"), /grid-template-columns:\s*minmax\(0, var\(--conversation-lane-width\)\);/);
    assert.match(ruleFor(".conversation-composer textarea"), /grid-area:\s*1 \/ 1;/);
    assert.match(ruleFor(".conversation-composer textarea"), /transform:\s*translateX\(var\(--conversation-lane-shift\)\);/);
    assert.match(ruleFor(".conversation-composer .icon-only"), /grid-area:\s*1 \/ 1;/);
    assert.match(ruleFor(".conversation-composer .icon-only"), /justify-self:\s*end;/);
    assert.match(ruleFor(".conversation-composer .icon-only"), /align-self:\s*end;/);
    assert.match(ruleFor(".conversation-composer .icon-only"), /margin:\s*0 14px 10px 0;/);
  });

  test("keeps the output navigator attached to the workspace edge", () => {
    assert.match(ruleFor(".output-navigator"), /left:\s*0;/);
    assert.doesNotMatch(ruleFor(".output-navigator"), /var\(--conversation-lane-shift\)/);
  });

  test("does not cover the thread scrollbar with the composer layer", () => {
    assert.match(ruleFor(".conversation-composer"), /background:\s*#ffffff;/);
    assert.match(ruleFor(".conversation-composer"), /pointer-events:\s*none;/);
    assert.match(ruleFor(".conversation-composer"), /right:\s*var\(--conversation-scrollbar-gutter\);/);
    assert.match(ruleFor(".conversation-composer textarea"), /pointer-events:\s*auto;/);
    assert.match(ruleFor(".conversation-composer .icon-only"), /pointer-events:\s*auto;/);
    assert.doesNotMatch(css, /\.conversation-shell\.is-summary-open \.conversation-composer \.icon-only/);
  });

  test("scrolls the conversation to the newest sent message", () => {
    [translatePage, posterPage].forEach((page) => {
      assert.match(page, /const threadRef = useRef<HTMLDivElement \| null>\(null\);/);
      assert.match(page, /thread\.scrollTo\(\{ top: thread\.scrollHeight, behavior: "smooth" \}\);/);
      assert.match(page, /<div className="conversation-thread" ref=\{threadRef\}>/);
    });
  });

  test("renders generated images as assistant messages", () => {
    [translatePage, posterPage].forEach((page) => {
      assert.match(page, /className="conversation-row agent generated-image-row"/);
      assert.doesNotMatch(page, /className="chat-avatar"/);
      assert.match(page, /<div className="generated-image-stack">/);
    });
  });

  test("renders chat messages without avatar circles", () => {
    [translatePage, posterPage, sharePage].forEach((page) => {
      assert.doesNotMatch(page, /<div className="chat-avatar">U<\/div>/);
      assert.doesNotMatch(page, /<div className="chat-avatar">P<\/div>/);
    });

    assert.doesNotMatch(css, /\.chat-avatar\s*\{/);
    assert.doesNotMatch(css, /\.conversation-row\.user \.chat-avatar\s*\{/);
    assert.match(ruleFor(".conversation-row .chat-bubble"), /max-width:\s*min\(720px, 100%\);/);
    assert.match(ruleFor(".conversation-row .generated-output"), /max-width:\s*min\(820px, 100%\);/);
  });

  test("persists uploaded files for restored sessions", () => {
    [translatePage, posterPage].forEach((page) => {
      assert.match(page, /readSessionUploadedFiles/);
      assert.match(page, /writeSessionUploadedFiles/);
      assert.match(page, /deleteSessionUploadedFiles/);
      assert.match(page, /restoreUploadedFilesForSession\(nextSessionId, initialState\.uploadedImages\)/);
      assert.match(page, /persistUploadedFilesForSession\(nextFiles\)/);
    });
  });

  test("copies and downloads generated images as image files", () => {
    [translatePage, posterPage].forEach((page) => {
      assert.match(page, /copyImageToClipboard/);
      assert.match(page, /downloadImageFile/);
      assert.match(page, /onDownload\(.*\.url, .*\.name, .*\.id\)|onDownload\(poster\.imageUrl, poster\.name, poster\.id\)/);
      assert.match(page, /clickedActionId/);
      assert.match(page, /getImageActionClass/);
      assert.match(page, /markImageActionClicked/);
      assert.doesNotMatch(page, /getImageActionClass\([^)]*copiedId/);
      assert.doesNotMatch(page, /navigator\.clipboard\.writeText/);
      assert.doesNotMatch(page, /download=\{/);
    });

    assert.match(ruleFor(".ghost-button.icon-button.is-clicked"), /background:\s*var\(--primary\);/);
    assert.match(ruleFor(".ghost-button.icon-button.is-clicked"), /transform:\s*scale\(0\.94\);/);
    assert.match(imageActions, /navigator\.clipboard\.write/);
    assert.match(imageActions, /new ClipboardItem/);
    assert.match(imageActions, /URL\.createObjectURL/);
    assert.match(imageActions, /getImageActionClass/);
  });

  test("keeps poster parameters user-facing and customizable", () => {
    assert.match(posterPage, /function PosterOptionField/);
    assert.match(posterPage, /const posterNoneOption = "None";/);
    assert.match(posterPage, /const posterCustomOption = "__custom__";/);
    assert.doesNotMatch(posterPage, /<span className="field-title">\{t\.poster\.outputLanguage\}<\/span>/);
    assert.doesNotMatch(posterPage, /<span className="field-title">\{t\.poster\.offer\}<\/span>/);
    assert.match(posterPage, /customPlaceholder=\{t\.poster\.customFormatPlaceholder\}/);
    assert.match(posterPage, /customPlaceholder=\{t\.poster\.customStylePlaceholder\}/);
    assert.match(posterPage, /customPlaceholder=\{t\.poster\.customPalettePlaceholder\}/);
  });

  test("validates uploads and custom option fields before generating", () => {
    assert.match(posterPage, /const canGeneratePosters = uploadedImages\.length > 0 && uploadedFiles\.length > 0 && !customPosterOptionMissing;/);
    assert.match(posterPage, /disabled=\{!results\.length && !canGeneratePosters\}/);
    assert.match(posterPage, /className=\{customValueMissing \? "is-invalid" : undefined\}/);
    assert.match(posterPage, /aria-invalid=\{customValueMissing\}/);
    assert.match(translatePage, /const canGenerateTranslation = uploadedImages\.length > 0 && uploadedFiles\.length > 0 && resolvedTargetLanguages\.length > 0/);
    assert.match(translatePage, /disabled=\{!generatedImages\.length && !canGenerateTranslation\}/);
    assert.match(ruleFor(".field-grid.two"), /align-items:\s*start;/);
  });

  test("moves initial generation prompts into the chat composer", () => {
    [translatePage, posterPage, sharePage].forEach((page) => {
      assert.doesNotMatch(page, /className="primary-button sidebar-generate"/);
      assert.match(page, /className="sidebar-chat-hint"/);
    });

    assert.doesNotMatch(translatePage, /<span className="field-title">\{t\.translate\.preferences\}<\/span>/);
    assert.match(translatePage, /chatInput:\s*t\.translate\.defaultPrompt/);
    assert.match(translatePage, /onSend=\{generatedImages\.length \? refineTranslation : generateTranslation\}/);

    assert.doesNotMatch(posterPage, /<span className="field-title">\{t\.poster\.creativeDirection\}<\/span>/);
    assert.match(posterPage, /chatInput:\s*t\.poster\.defaults\.creativeDirection/);
    assert.match(posterPage, /onSend=\{results\.length \? refinePosters : generatePosters\}/);

    assert.doesNotMatch(sharePage, /<span className="field-title">\{t\.share\.offer\}<\/span>/);
    assert.doesNotMatch(sharePage, /<span className="field-title">\{t\.share\.extraNotes\}<\/span>/);
    assert.match(sharePage, /const \[restaurantName, setRestaurantName\] = useState\(\(\) => t\.share\.defaults\.restaurantName\)/);
    assert.match(sharePage, /const \[headline, setHeadline\] = useState\(\(\) => t\.share\.defaults\.headline\)/);
    assert.match(sharePage, /restaurantName:\s*t\.share\.defaults\.restaurantName/);
    assert.match(sharePage, /headline:\s*t\.share\.defaults\.headline/);
    assert.match(sharePage, /getDefaultShareSessionState\(t: Translation\)/);
  });

  test("migrates legacy poster dish-name defaults to the current locale theme", () => {
    assert.match(posterPage, /const legacyPosterDefaultValues/);
    assert.match(posterPage, /"炭烤鸡肉饭"/);
    assert.match(posterPage, /legacyPosterDefaultValues\[key\]\?\.includes\(trimmedValue\)/);
  });

  test("adds generated images as assistant messages after chat sends", () => {
    assert.match(posterPage, /generatePoster\(\{/);
    assert.match(posterPage, /setResults\(\(current\) => \[\.\.\.current, nextPoster\]\)/);
    assert.match(posterPage, /role: "agent", resultIds: \[nextPoster\.id\]/);
    assert.match(posterPage, /const threadMessages: ChatMessage\[\]/);
    assert.match(translatePage, /translateMenu\(\{/);
    assert.match(translatePage, /role: "agent", imageIds: nextImages\.map\(\(image\) => image\.id\)/);
    assert.match(translatePage, /setGeneratedImages\(\(current\) => \[\.\.\.current, \.\.\.nextImages\]\)/);
    assert.match(translatePage, /const threadMessages: ChatMessage\[\]/);
  });

  test("sends translation chat prompts and refinements to the backend", () => {
    assert.match(apiClient, /if \(input\.prompt\) form\.append\("prompt", input\.prompt\);/);
    assert.match(apiClient, /if \(input\.refinement\) form\.append\("refinement", input\.refinement\);/);
    assert.match(translatePage, /promptOverride: message/);
    assert.match(translatePage, /refinement: message/);
    assert.match(translatePage, /prompt: promptOverride \?\? prompt/);
  });

  test("shows backend generation errors instead of swallowing them", () => {
    [posterPage, translatePage].forEach((page) => {
      assert.match(page, /catch \(generationError\)/);
      assert.match(page, /generationError instanceof Error \? generationError\.message/);
      assert.match(page, /setError\(message\)/);
    });
  });

  test("scopes image-generation sessions to a persistent browser ID", () => {
    assert.match(apiClient, /promolingo:browser-client-id/);
    assert.match(apiClient, /crypto\.randomUUID\(\)/);
    assert.match(apiClient, /localStorage\.getItem/);
    assert.match(apiClient, /"X-PromoLingo-Client-Id"/);
    assert.match(apiClient, /generatePoster[\s\S]*browserClientHeaders\(\)/);
    assert.match(apiClient, /translateMenu[\s\S]*browserClientHeaders\(\)/);
  });
});
