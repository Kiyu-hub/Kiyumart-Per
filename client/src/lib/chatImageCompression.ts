const CHAT_IMAGE_MAX_EDGE = 1920;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not compress this image in your browser."));
    }, type, quality);
  });
}

export async function compressChatImage(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes) return file;
  if (file.type === "image/gif") {
    throw new Error("This GIF is too large to attach. Choose a smaller image instead.");
  }
  if (typeof createImageBitmap !== "function") {
    throw new Error("Image compression is not supported by this browser.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image format cannot be compressed in your browser. Try a JPG, PNG, or WebP image.");
  }

  try {
    const canvas = document.createElement("canvas");
    const initialScale = Math.min(1, CHAT_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const webpSupported = canvas.toDataURL("image/webp").startsWith("data:image/webp");
    const outputType = webpSupported ? "image/webp" : "image/jpeg";
    const extension = webpSupported ? ".webp" : ".jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "");

    for (const maxEdge of [CHAT_IMAGE_MAX_EDGE, 1600, 1280, 1024, 800]) {
      const scale = Math.min(initialScale, maxEdge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not compress this image in your browser.");
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
        const blob = await canvasToBlob(canvas, outputType, quality);
        if (blob.size <= maxBytes) {
          return new File([blob], `${baseName}${extension}`, {
            type: outputType,
            lastModified: file.lastModified,
          });
        }
      }
    }

    throw new Error("This image could not be compressed enough to attach. Choose a smaller image.");
  } finally {
    bitmap.close();
  }
}
