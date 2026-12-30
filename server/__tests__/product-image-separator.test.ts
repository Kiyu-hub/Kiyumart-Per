import assert from "node:assert/strict";
import sharp from "sharp";
import {
  cropAndEnhanceProductImage,
  detectProductsInImage,
  isValidProductCropBox,
  prepareProductImage,
} from "../productImageSeparator";

async function run() {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  let capturedRequest: any = null;
  let capturedUrl = "";
  let capturedHeaders: Record<string, string> = {};
  const fakeFetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedHeaders = init?.headers as Record<string, string>;
    capturedRequest = JSON.parse(String(init?.body || "{}"));
    return new Response(JSON.stringify({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              products: [{
                label: "Watch",
                confidence: 0.6,
                box: { x: 100, y: 150, width: 300, height: 600 },
                reviewReason: "The strap is partly obscured.",
                detailCrops: [],
              }],
            }),
          }],
        },
      }],
    }), { status: 200 });
  }) as typeof fetch;

  try {
    const sourceBuffer = await sharp({
      create: { width: 300, height: 400, channels: 3, background: "#bfaa88" },
    }).png().toBuffer();
    const prepared = await prepareProductImage(sourceBuffer);
    const detections = await detectProductsInImage(prepared, 2, fakeFetcher, "stored-gemini-key");

    assert.equal(detections.length, 1);
    assert.equal(detections[0].label, "Watch");
    assert.equal(detections[0].confidence, 0.6);
    assert.match(detections[0].reviewReason || "", /partly obscured/);
    assert.match(detections[0].reviewReason || "", /Low detection confidence/);
    assert.match(detections[0].reviewReason || "", /2 were expected/);
    assert.deepEqual(detections[0].detailCrops, []);
    assert.equal(capturedUrl.includes("test-key"), false);
    assert.equal(capturedHeaders["x-goog-api-key"], "stored-gemini-key");
    assert.equal(capturedRequest.contents[0].parts[1].inlineData.mimeType, "image/png");
    assert.ok(capturedRequest.contents[0].parts[1].inlineData.data.length > 0);

    await detectProductsInImage(prepared, 2, fakeFetcher);
    assert.equal(capturedHeaders["x-goog-api-key"], "test-key");

    assert.equal(isValidProductCropBox({ x: 900, y: 0, width: 200, height: 100 }), false);
    assert.equal(isValidProductCropBox({ x: 0, y: 0, width: 1000, height: 1000 }), true);
    const crop = await cropAndEnhanceProductImage(prepared.buffer, { x: 0, y: 0, width: 250, height: 250 });
    const cropMetadata = await sharp(crop.buffer).metadata();
    assert.ok(cropMetadata.width && cropMetadata.height);
    assert.equal(cropMetadata.format, "webp");
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }

  const restoredKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      detectProductsInImage(
        { buffer: Buffer.from("unused"), mimeType: "image/png", width: 1, height: 1 },
        null,
        (async () => { throw new Error("The AI request must not run without a key."); }) as typeof fetch,
      ),
      /Gemini API key in Superadmin Settings/,
    );
  } finally {
    if (restoredKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = restoredKey;
  }

  console.log("product-image-separator.test passed");
}

run().catch((error) => {
  console.error("product-image-separator.test failed", error);
  throw error;
});
