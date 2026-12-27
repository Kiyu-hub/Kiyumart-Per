import assert from "node:assert/strict";
import test from "node:test";
import { parseCloudinaryAssetUrl } from "./cloudinaryAsset";

test("extracts a Cloudinary image id after delivery transformations and version", () => {
  assert.deepEqual(
    parseCloudinaryAssetUrl("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v123/kiyumart/items/shirt.jpg"),
    { cloudName: "demo", publicId: "kiyumart/items/shirt", resourceType: "image" },
  );
});

test("extracts video and raw resource types", () => {
  assert.deepEqual(
    parseCloudinaryAssetUrl("https://res.cloudinary.com/demo/video/upload/v42/media/clip.mp4"),
    { cloudName: "demo", publicId: "media/clip", resourceType: "video" },
  );
  assert.deepEqual(
    parseCloudinaryAssetUrl("https://res.cloudinary.com/demo/raw/upload/v7/docs/manual.pdf"),
    { cloudName: "demo", publicId: "docs/manual.pdf", resourceType: "raw" },
  );
});

test("returns null for non-Cloudinary or malformed URLs", () => {
  assert.equal(parseCloudinaryAssetUrl("https://example.test/image.jpg"), null);
  assert.equal(parseCloudinaryAssetUrl("not a url"), null);
});
