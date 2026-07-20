// Thin client for the PromoLingo backend (server/, default http://localhost:3001).
// Override the base URL with NEXT_PUBLIC_API_BASE_URL when the backend runs
// elsewhere.

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001"
).replace(/\/+$/, "");

const browserClientIdStorageKey = "promolingo:browser-client-id";
const browserClientIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let fallbackBrowserClientId = "";

function getBrowserClientId(): string {
  if (typeof window === "undefined") return "";

  try {
    const stored = localStorage.getItem(browserClientIdStorageKey)?.trim() ?? "";
    if (browserClientIdPattern.test(stored)) return stored;

    const created = crypto.randomUUID();
    localStorage.setItem(browserClientIdStorageKey, created);
    return created;
  } catch {
    if (!fallbackBrowserClientId) fallbackBrowserClientId = crypto.randomUUID();
    return fallbackBrowserClientId;
  }
}

function browserClientHeaders(): Record<string, string> {
  const clientId = getBrowserClientId();
  return clientId ? { "X-PromoLingo-Client-Id": clientId } : {};
}

export type PosterStyle = string;

export type ComplianceIssue = {
  category: string;
  detail: string;
  severity: string;
};

export type PosterReview = {
  // null when the review agent was unavailable (see `error`).
  compliant: boolean | null;
  issues: ComplianceIssue[];
  attempts?: number;
  regenerated?: boolean;
  error?: string;
};

export type PosterResponse = {
  imageUrl: string;
  storageKey: string;
  prompt: string;
  reasoningEnabled: boolean;
  // Present when the backend has REVIEW_WORKFLOW_ENABLED=true; null otherwise.
  review?: PosterReview | null;
  // True when the compliance review triggered an automatic regeneration.
  regenerated?: boolean;
};

export type MenuLanguage = {
  code: string;
  name: string;
};

export type MenuTranslationResult = {
  imageUrl: string;
  storageKey: string;
  targetLanguage: string;
};

export type MenuTranslationResponse = {
  results: MenuTranslationResult[];
};

// Read a { error } body when present, otherwise fall back to the status text so
// callers always get a useful message.
async function toError(response: Response): Promise<Error> {
  let message = `Request failed with status ${response.status}`;
  try {
    const body = await response.json();
    if (body && typeof body.error === "string" && body.error.trim()) {
      message = body.error;
    }
  } catch {
    // Non-JSON error body; keep the status-based message.
  }
  return new Error(message);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    throw await toError(response);
  }
  return (await response.json()) as T;
}

export async function fetchPosterStyles(): Promise<PosterStyle[]> {
  const data = await requestJson<{ styles: PosterStyle[] }>("/api/poster/styles");
  return Array.isArray(data.styles) ? data.styles : [];
}

export async function fetchMenuLanguages(): Promise<MenuLanguage[]> {
  const data = await requestJson<{ languages: MenuLanguage[] }>("/api/menu/languages");
  return Array.isArray(data.languages) ? data.languages : [];
}

export type GeneratePosterInput = {
  images: File[];
  style?: string;
  prompt?: string;
  restaurantName?: string;
  additionalDetails?: string;
  // BCP-47 UI locale so the review reason is returned in the user's language.
  reviewLanguage?: string;
};

export async function generatePoster(input: GeneratePosterInput): Promise<PosterResponse> {
  const form = new FormData();
  for (const image of input.images) {
    form.append("images", image);
  }
  if (input.style) form.append("style", input.style);
  if (input.prompt) form.append("prompt", input.prompt);
  if (input.restaurantName) form.append("restaurantName", input.restaurantName);
  if (input.additionalDetails) form.append("additionalDetails", input.additionalDetails);
  if (input.reviewLanguage) form.append("reviewLanguage", input.reviewLanguage);

  return requestJson<PosterResponse>("/api/poster/generate", {
    method: "POST",
    headers: browserClientHeaders(),
    body: form
  });
}

export type TranslateMenuInput = {
  image: File;
  targetLanguages: string[];
  prompt?: string;
  refinement?: string;
};

export async function translateMenu(input: TranslateMenuInput): Promise<MenuTranslationResponse> {
  const form = new FormData();
  form.append("image", input.image);
  form.append("targetLanguages", input.targetLanguages.join(","));
  if (input.prompt) form.append("prompt", input.prompt);
  if (input.refinement) form.append("refinement", input.refinement);

  return requestJson<MenuTranslationResponse>("/api/menu/translate", {
    method: "POST",
    headers: browserClientHeaders(),
    body: form
  });
}

export type CaptionResponse = {
  text: string;
  hashtags: string[];
};

export type GenerateCaptionInput = {
  platform?: string;
  restaurantName?: string;
  headline?: string;
  offer?: string;
  language?: string;
  audience?: string;
  extraNotes?: string;
  previousCaption?: string;
  refinement?: string;
};

export async function generateCaption(input: GenerateCaptionInput): Promise<CaptionResponse> {
  const data = await requestJson<CaptionResponse>("/api/caption", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });

  return {
    text: typeof data.text === "string" ? data.text : "",
    hashtags: Array.isArray(data.hashtags) ? data.hashtags : []
  };
}
