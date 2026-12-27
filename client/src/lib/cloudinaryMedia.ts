const CLOUDINARY_TRANSFORM_SEGMENT = /^(?:[a-z]_[^,]+)(?:,(?:[a-z]_[^,]+))*$/;
const CLOUDINARY_ANGLE = /^a_(-?\d+)$/;

function parseCloudinaryUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !(
        url.hostname.toLowerCase() === "cloudinary.com" ||
        url.hostname.toLowerCase().endsWith(".cloudinary.com")
      ) ||
      !url.pathname.split("/").includes("upload")
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function getUploadPath(url: URL): { segments: string[]; uploadIndex: number; transformIndex: number } | null {
  const segments = url.pathname.split("/");
  const uploadIndex = segments.lastIndexOf("upload");
  if (uploadIndex < 0) return null;

  const nextSegment = segments[uploadIndex + 1] || "";
  const transformIndex = CLOUDINARY_TRANSFORM_SEGMENT.test(nextSegment)
    ? uploadIndex + 1
    : -1;

  return { segments, uploadIndex, transformIndex };
}

export function isCloudinaryMediaUrl(value: string): boolean {
  const url = parseCloudinaryUrl(value);
  return Boolean(url && getUploadPath(url));
}

export function restoreCloudinaryOriginalUrl(value: string): string | null {
  const url = parseCloudinaryUrl(value);
  if (!url) return null;

  const segments = url.pathname.split("/");
  const uploadIndex = segments.lastIndexOf("upload");
  if (uploadIndex < 0) return null;

  const isVersion = (segment: string) => /^v\d+$/.test(segment);
  const assetIndex = segments.findIndex(
    (segment, index) =>
      index > uploadIndex &&
      (isVersion(segment) || !CLOUDINARY_TRANSFORM_SEGMENT.test(segment)),
  );
  if (assetIndex < 0) return null;

  url.pathname = [...segments.slice(0, uploadIndex + 1), ...segments.slice(assetIndex)].join("/");
  return url.toString();
}

export function getCloudinaryMediaRotation(value: string): number {
  const url = parseCloudinaryUrl(value);
  if (!url) return 0;

  const path = getUploadPath(url);
  if (!path || path.transformIndex < 0) return 0;

  const angle = (path.segments[path.transformIndex] || "")
    .split(",")
    .map((part) => part.match(CLOUDINARY_ANGLE))
    .find(Boolean)?.[1];
  const numericAngle = angle === undefined ? 0 : Number(angle);
  return Number.isFinite(numericAngle) ? ((numericAngle % 360) + 360) % 360 : 0;
}

export function rotateCloudinaryMediaUrl(value: string, degrees: number): string | null {
  const url = parseCloudinaryUrl(value);
  if (!url || ![0, 90, 180, 270].includes(degrees)) return null;

  const path = getUploadPath(url);
  if (!path) return null;

  const existingTransform = path.transformIndex >= 0
    ? path.segments[path.transformIndex].split(",")
    : [];
  const remainingTransforms = existingTransform.filter((part) => !CLOUDINARY_ANGLE.test(part));

  if (degrees !== 0) remainingTransforms.push(`a_${degrees}`);

  if (remainingTransforms.length > 0) {
    if (path.transformIndex >= 0) {
      path.segments[path.transformIndex] = remainingTransforms.join(",");
    } else {
      path.segments.splice(path.uploadIndex + 1, 0, remainingTransforms.join(","));
    }
  } else if (path.transformIndex >= 0) {
    path.segments.splice(path.transformIndex, 1);
  }

  url.pathname = path.segments.join("/");
  return url.toString();
}
