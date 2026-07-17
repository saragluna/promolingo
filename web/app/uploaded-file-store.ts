import { UploadedImage } from "./uploaded-images";

export type UploadedFileScope = "poster" | "translate";

const uploadedFilesDbName = "promolingo-uploaded-files";
const uploadedFilesStoreName = "sessionFiles";
const uploadedFilesDbVersion = 1;

type UploadedFilesRecord = {
  id: string;
  files: File[];
  updatedAt: number;
};

export async function readSessionUploadedFiles(scope: UploadedFileScope, sessionId: string, uploadedImages: UploadedImage[]) {
  if (!canUseIndexedDb() || !sessionId || !uploadedImages.length) {
    return [];
  }

  try {
    const record = await readUploadedFilesRecord(getUploadedFilesRecordId(scope, sessionId));
    return reconcileUploadedFiles(record?.files ?? [], uploadedImages);
  } catch {
    return [];
  }
}

export async function writeSessionUploadedFiles(scope: UploadedFileScope, sessionId: string, files: File[]) {
  if (!canUseIndexedDb() || !sessionId) {
    return;
  }

  const record: UploadedFilesRecord = {
    id: getUploadedFilesRecordId(scope, sessionId),
    files,
    updatedAt: Date.now()
  };

  try {
    await writeUploadedFilesRecord(record);
  } catch {
    // Upload metadata remains usable when browser file persistence is unavailable.
  }
}

export async function deleteSessionUploadedFiles(scope: UploadedFileScope, sessionId: string) {
  if (!canUseIndexedDb() || !sessionId) {
    return;
  }

  try {
    await deleteUploadedFilesRecord(getUploadedFilesRecordId(scope, sessionId));
  } catch {
    // A stale cached file is harmless and will not be referenced by an archived session.
  }
}

function reconcileUploadedFiles(files: File[], uploadedImages: UploadedImage[]) {
  return uploadedImages.flatMap((image) => {
    const file = files.find((candidate) => isSameUploadedFile(candidate, image));
    return file ? [file] : [];
  });
}

function isSameUploadedFile(file: File, image: UploadedImage) {
  return file.name === image.name
    && file.size === image.size
    && file.type === image.type
    && file.lastModified === image.lastModified;
}

function getUploadedFilesRecordId(scope: UploadedFileScope, sessionId: string) {
  return `${scope}:${sessionId}`;
}

async function readUploadedFilesRecord(id: string) {
  const db = await openUploadedFilesDb();

  return new Promise<UploadedFilesRecord | undefined>((resolve, reject) => {
    const request = db
      .transaction(uploadedFilesStoreName, "readonly")
      .objectStore(uploadedFilesStoreName)
      .get(id);

    request.onsuccess = () => resolve(isUploadedFilesRecord(request.result) ? request.result : undefined);
    request.onerror = () => reject(request.error);
  }).finally(() => {
    db.close();
  });
}

async function writeUploadedFilesRecord(record: UploadedFilesRecord) {
  const db = await openUploadedFilesDb();

  return new Promise<void>((resolve, reject) => {
    const request = db
      .transaction(uploadedFilesStoreName, "readwrite")
      .objectStore(uploadedFilesStoreName)
      .put(record);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  }).finally(() => {
    db.close();
  });
}

async function deleteUploadedFilesRecord(id: string) {
  const db = await openUploadedFilesDb();

  return new Promise<void>((resolve, reject) => {
    const request = db
      .transaction(uploadedFilesStoreName, "readwrite")
      .objectStore(uploadedFilesStoreName)
      .delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  }).finally(() => {
    db.close();
  });
}

function openUploadedFilesDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(uploadedFilesDbName, uploadedFilesDbVersion);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(uploadedFilesStoreName)) {
        db.createObjectStore(uploadedFilesStoreName, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function canUseIndexedDb() {
  return typeof indexedDB !== "undefined";
}

function isUploadedFilesRecord(value: unknown): value is UploadedFilesRecord {
  return isRecord(value)
    && typeof value.id === "string"
    && Array.isArray(value.files)
    && value.files.every((file) => file instanceof File);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
