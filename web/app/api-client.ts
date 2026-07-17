// Thin client for the PromoLingo backend (server/, default http://localhost:3001).
// Override the base URL with NEXT_PUBLIC_API_BASE_URL when the backend runs
// elsewhere.

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001"
).replace(/\/+$/, "");

export type PosterStyle = string;

export type PosterResponse = {
  imageUrl: string;
  storageKey: string;
  prompt: string;
  reasoningEnabled: boolean;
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

  return requestJson<PosterResponse>("/api/poster/generate", {
    method: "POST",
    body: form
  });
}

export type TranslateMenuInput = {
  image: File;
  targetLanguages: string[];
};

export async function translateMenu(input: TranslateMenuInput): Promise<MenuTranslationResponse> {
  const form = new FormData();
  form.append("image", input.image);
  form.append("targetLanguages", input.targetLanguages.join(","));

  return requestJson<MenuTranslationResponse>("/api/menu/translate", {
    method: "POST",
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
