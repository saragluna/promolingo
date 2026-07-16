export type UploadedImage = {
  name: string;
  size: number;
  type: string;
  lastModified: number;
};

type UploadedFileLike = {
  lastModified?: unknown;
  name?: unknown;
  size?: unknown;
  type?: unknown;
};

export function createUploadedImages(files: Iterable<UploadedFileLike> | ArrayLike<UploadedFileLike>): UploadedImage[] {
  return Array.from(files).flatMap((file): UploadedImage[] => {
    const image = normalizeUploadedImage(file);
    return image ? [image] : [];
  });
}

export function readUploadedImages(value: unknown, legacyUploadedFile: unknown): UploadedImage[] {
  if (Array.isArray(value)) {
    return value.flatMap((item): UploadedImage[] => {
      const image = normalizeUploadedImage(item);
      return image ? [image] : [];
    });
  }

  if (typeof legacyUploadedFile === "string" && legacyUploadedFile.trim()) {
    return [{
      name: legacyUploadedFile,
      size: 0,
      type: "",
      lastModified: 0
    }];
  }

  return [];
}

export function removeUploadedImageAtIndex(images: UploadedImage[], index: number) {
  return images.filter((_, currentIndex) => currentIndex !== index);
}

export function getUploadedImageSessionTitle(images: UploadedImage[], fallback: string) {
  const firstImageName = images[0]?.name;
  const firstImageStem = firstImageName ? getFileNameStem(firstImageName) : "";

  if (!firstImageStem) {
    return fallback;
  }

  if (images.length <= 1) {
    return firstImageStem;
  }

  return `${firstImageStem} +${images.length - 1}`;
}

function normalizeUploadedImage(value: unknown): UploadedImage | null {
  if (!isRecord(value) || typeof value.name !== "string" || !value.name.trim()) {
    return null;
  }

  return {
    name: value.name,
    size: readNumber(value.size),
    type: typeof value.type === "string" ? value.type : "",
    lastModified: readNumber(value.lastModified)
  };
}

function getFileNameStem(fileName: string) {
  const normalizedFileName = fileName.trim();

  if (!normalizedFileName) {
    return "";
  }

  const lastDotIndex = normalizedFileName.lastIndexOf(".");
  return lastDotIndex > 0 ? normalizedFileName.slice(0, lastDotIndex) : normalizedFileName;
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
