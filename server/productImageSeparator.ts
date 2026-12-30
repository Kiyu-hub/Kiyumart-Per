import sharp from "sharp";
import type { ProductImageCropBox, ProductImageDetailCrop } from "@shared/schema";

export const PRODUCT_IMAGE_SEPARATOR_MAX_PRODUCTS = 12;
export const PRODUCT_IMAGE_SEPARATOR_MAX_PIXELS = 30_000_000;

export interface ProductImageDetection {
  label: string;
  box: ProductImageCropBox;
  confidence: number;
  reviewReason: string | null;
  detailCrops: ProductImageDetailCrop[];
}

export interface PreparedProductImage {
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
}

export function isValidProductCropBox(value: unknown): value is ProductImageCropBox {
  if (!value || typeof value !== "object") return false;
  const box = value as Record<string, unknown>;
  const coordinates = [box.x, box.y, box.width, box.height];
  if (!coordinates.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate))) return false;
  const [x, y, width, height] = coordinates as number[];
  return x >= 0 && y >= 0 && width >= 10 && height >= 10
    && x + width <= 1000 && y + height <= 1000;
}

function parseGeminiJson(responseText: string): unknown {
  const text = responseText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(text);
}

export async function prepareProductImage(buffer: Buffer): Promise<PreparedProductImage> {
  const oriented = await sharp(buffer).rotate().toBuffer();
  const metadata = await sharp(oriented).metadata();
  const allowedFormats: Record<string, string> = {
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };
  const mimeType = metadata.format ? allowedFormats[metadata.format] : undefined;
  const width = metadata.width || 0;
  const height = metadata.height || 0;
  if (!mimeType || !width || !height) {
    throw new Error("Upload a valid JPG, PNG, or WebP image.");
  }
  if (width * height > PRODUCT_IMAGE_SEPARATOR_MAX_PIXELS) {
    throw new Error("This image is too large to process. Use an image under 30 megapixels.");
  }
  return { buffer: oriented, mimeType, width, height };
}

export async function detectProductsInImage(
  image: PreparedProductImage,
  requestedCount: number | null,
  fetcher: typeof fetch = fetch,
  configuredApiKey?: string,
): Promise<ProductImageDetection[]> {
  const apiKey = String(configuredApiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("AI image separation is not configured. Add a Gemini API key in Superadmin Settings or set GEMINI_API_KEY on the server.");
  }

  const countInstruction = requestedCount
    ? `The administrator expects about ${requestedCount} products. Report only products actually visible; do not invent products to match this count.`
    : "Detect the number of distinct products automatically.";
  const prompt = [
    "Inspect this source product photograph. Return only JSON with a products array.",
    countInstruction,
    "Detect distinct sellable products, treating pieces of one matching set as one product. Do not count reflections or shadows.",
    "For each product return: label (short visible product type only), confidence (0 to 1), box, reviewReason, and detailCrops.",
    "All boxes use normalized integer coordinates from 0 to 1000 with x/y at top-left and width/height. Include the complete visible product and a small margin.",
    "Return up to two detailCrops, each with a short label and a box around a visible detail of this same product. Only return crops where the source has enough pixels and the detail is clearly visible.",
    "Never infer or describe hidden parts, brands, materials, or features. If a product is obscured, cut off, unclear, or a detail is not supported by the pixels, include a concise reviewReason and omit that detail crop.",
    `Return no more than ${PRODUCT_IMAGE_SEPARATOR_MAX_PRODUCTS} products. JSON shape: {"products":[{"label":"watch","confidence":0.92,"box":{"x":100,"y":100,"width":300,"height":500},"reviewReason":null,"detailCrops":[{"label":"dial","box":{"x":150,"y":150,"width":120,"height":120}}]}]}`,
  ].join(" ");

  const response = await fetcher(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: image.mimeType, data: image.buffer.toString("base64") } },
          ],
        }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(60_000),
    },
  );
  if (!response.ok) {
    if (response.status === 429) throw new Error("The image AI service is busy or its quota is exhausted. Please retry later.");
    throw new Error(`The image AI service could not analyze this photo (HTTP ${response.status}).`);
  }

  const payload = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const responseText = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!responseText) throw new Error("The image AI service returned no detections. Try another photo or add crops manually.");

  let parsed: unknown;
  try {
    parsed = parseGeminiJson(responseText);
  } catch {
    throw new Error("The image AI service returned an unreadable result. Please retry.");
  }
  const rawProducts = (parsed as { products?: unknown })?.products;
  if (!Array.isArray(rawProducts)) throw new Error("The image AI service returned an invalid detection list. Please retry.");

  const detections = rawProducts.slice(0, PRODUCT_IMAGE_SEPARATOR_MAX_PRODUCTS).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const entry = raw as Record<string, unknown>;
    if (!isValidProductCropBox(entry.box)) return [];
    const mainBox = entry.box;
    const confidenceValue = Number(entry.confidence);
    const confidence = Number.isFinite(confidenceValue) ? Math.min(1, Math.max(0, confidenceValue)) : 0;
    const reviewReason = typeof entry.reviewReason === "string" && entry.reviewReason.trim()
      ? entry.reviewReason.trim().slice(0, 300)
      : null;
    const details = Array.isArray(entry.detailCrops)
      ? entry.detailCrops.flatMap((detail) => {
        if (!detail || typeof detail !== "object") return [];
        const candidate = detail as Record<string, unknown>;
        if (!isValidProductCropBox(candidate.box)) return [];
        const detailBox = candidate.box;
        if (
          detailBox.x < mainBox.x - 20
          || detailBox.y < mainBox.y - 20
          || detailBox.x + detailBox.width > mainBox.x + mainBox.width + 20
          || detailBox.y + detailBox.height > mainBox.y + mainBox.height + 20
        ) return [];
        const label = typeof candidate.label === "string" ? candidate.label.trim().slice(0, 80) : "";
        return label ? [{ label, box: candidate.box }] : [];
      }).slice(0, 2)
      : [];
    const confidenceReason = confidence < 0.75 ? "Low detection confidence; confirm the crop manually." : null;
    const detailsReason = details.length < 2 ? "Fewer than two clear detail views were visible in the source." : null;
    const combinedReason = [reviewReason, confidenceReason, detailsReason].filter(Boolean).join(" ");

    return [{
      label: typeof entry.label === "string" && entry.label.trim()
        ? entry.label.trim().slice(0, 80)
        : `Product ${index + 1}`,
      box: mainBox,
      confidence,
      reviewReason: combinedReason || null,
      detailCrops: details,
    }];
  });

  if (detections.length === 0) {
    throw new Error("No clear products were detected. Try another photo or add a crop manually.");
  }
  if (requestedCount && detections.length !== requestedCount) {
    const note = `Detected ${detections.length} product(s), but ${requestedCount} were expected. Verify the count and crops.`;
    return detections.map((item) => ({
      ...item,
      reviewReason: [item.reviewReason, note].filter(Boolean).join(" "),
    }));
  }
  return detections;
}

export async function cropAndEnhanceProductImage(
  imageBuffer: Buffer,
  box: ProductImageCropBox,
  options: { padding?: number; outputLimit?: number } = {},
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const metadata = await sharp(imageBuffer).metadata();
  const sourceWidth = metadata.width || 0;
  const sourceHeight = metadata.height || 0;
  if (!sourceWidth || !sourceHeight || !isValidProductCropBox(box)) {
    throw new Error("The crop box is invalid for this image.");
  }

  const padding = Math.max(0, Math.min(0.1, options.padding ?? 0.035));
  const left = Math.max(0, Math.floor((box.x / 1000 - padding) * sourceWidth));
  const top = Math.max(0, Math.floor((box.y / 1000 - padding) * sourceHeight));
  const right = Math.min(sourceWidth, Math.ceil(((box.x + box.width) / 1000 + padding) * sourceWidth));
  const bottom = Math.min(sourceHeight, Math.ceil(((box.y + box.height) / 1000 + padding) * sourceHeight));
  const cropWidth = right - left;
  const cropHeight = bottom - top;
  if (cropWidth < 2 || cropHeight < 2) throw new Error("The crop area is too small.");

  const { data, info } = await sharp(imageBuffer)
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .resize({
      width: options.outputLimit ?? 2000,
      height: options.outputLimit ?? 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .median(3)
    .sharpen({ sigma: 0.6, m1: 0.4, m2: 1 })
    .webp({ quality: 94, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  return { buffer: data, width: info.width, height: info.height };
}

export function buildEnhancedProductImageUrl(url: string, width: number, height: number): string {
  if (!url.startsWith("https://res.cloudinary.com/") || !url.includes("/image/upload/")) return url;
  const effects = [
    width * height < 1_000_000 ? "e_upscale" : null,
    "e_auto_brightness",
    "e_auto_contrast",
    "e_sharpen:25",
  ].filter(Boolean).join("/");
  return url.replace("/image/upload/", `/image/upload/${effects}/`);
}
