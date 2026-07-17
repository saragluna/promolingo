export type ImageActionKind = "copy" | "download";

export function getImageActionId(id: string, action: ImageActionKind) {
  return `${id}:${action}`;
}

export function getImageActionClass(isClicked: boolean) {
  return isClicked
    ? "ghost-button compact icon-button is-clicked"
    : "ghost-button compact icon-button";
}

export async function copyImageToClipboard(imageUrl: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Image clipboard is not supported in this browser.");
  }

  const imageBlob = await fetchImageBlob(imageUrl);
  const clipboardBlob = await getClipboardImageBlob(imageBlob);

  await navigator.clipboard.write([
    new ClipboardItem({
      [clipboardBlob.type]: clipboardBlob
    })
  ]);
}

export async function downloadImageFile(imageUrl: string, fileName: string) {
  const imageBlob = await fetchImageBlob(imageUrl);
  const objectUrl = URL.createObjectURL(imageBlob);
  const link = document.createElement("a");

  try {
    link.href = objectUrl;
    link.download = fileName || "promolingo-image.png";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}

async function fetchImageBlob(imageUrl: string) {
  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error(`Image request failed with status ${response.status}`);
  }

  const blob = await response.blob();

  if (!blob.type.startsWith("image/")) {
    throw new Error("The requested file is not an image.");
  }

  return blob;
}

async function getClipboardImageBlob(blob: Blob) {
  if (blob.type === "image/png") {
    return blob;
  }

  return convertImageBlobToPng(blob);
}

async function convertImageBlobToPng(blob: Blob) {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");

  if (!context) {
    image.close();
    throw new Error("Could not prepare image for copying.");
  }

  context.drawImage(image, 0, 0);
  image.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((pngBlob) => {
      if (pngBlob) {
        resolve(pngBlob);
        return;
      }

      reject(new Error("Could not convert image for copying."));
    }, "image/png");
  });
}
