export type CloudinaryResourceType = "image" | "video" | "raw";

export interface CloudinaryAsset {
  cloudName: string;
  publicId: string;
  resourceType: CloudinaryResourceType;
}

export function parseCloudinaryAssetUrl(value: string): CloudinaryAsset | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.hostname !== "res.cloudinary.com") return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const uploadIndex = segments.indexOf("upload");
  if (uploadIndex < 1) return null;

  const resourceType = segments[uploadIndex - 1];
  if (resourceType !== "image" && resourceType !== "video" && resourceType !== "raw") return null;

  let assetStart = segments.findIndex((segment, index) => index > uploadIndex && /^v\d+$/.test(segment));
  if (assetStart >= 0) {
    assetStart += 1;
  } else {
    assetStart = uploadIndex + 1;
    while (
      assetStart < segments.length &&
      (segments[assetStart].includes(",") || /^(?:a|b|bo|c|d|e|f|fl|g|h|if|l|o|q|r|t|u|w|x|y|z|ac|ar|br|du|eo|pg|so|vc|vs)_/.test(segments[assetStart]))
    ) {
      assetStart += 1;
    }
  }

  const publicIdParts = segments.slice(assetStart).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (!segments[0] || publicIdParts.length === 0) return null;
  const lastPartIndex = publicIdParts.length - 1;
  if (resourceType !== "raw") {
    publicIdParts[lastPartIndex] = publicIdParts[lastPartIndex].replace(
      /\.(?:avif|bmp|gif|jpe?g|png|svg|tiff?|webp|mp4|mov|webm)$/i,
      "",
    );
  }
  const publicId = publicIdParts.join("/");
  if (!publicId) return null;

  return {
    cloudName: segments[0],
    publicId,
    resourceType,
  };
}
