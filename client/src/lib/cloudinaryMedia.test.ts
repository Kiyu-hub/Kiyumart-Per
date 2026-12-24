import assert from "node:assert/strict";
import {
  getCloudinaryMediaRotation,
  isCloudinaryMediaUrl,
  rotateCloudinaryMediaUrl,
} from "./cloudinaryMedia";

const source = "https://res.cloudinary.com/demo/image/upload/v1700000000/products/item.jpg";
assert.equal(isCloudinaryMediaUrl(source), true);

const rotated90 = rotateCloudinaryMediaUrl(source, 90);
assert.equal(
  rotated90,
  "https://res.cloudinary.com/demo/image/upload/a_90/v1700000000/products/item.jpg",
);
assert.equal(getCloudinaryMediaRotation(rotated90!), 90);

const rotated180 = rotateCloudinaryMediaUrl(rotated90!, 180);
assert.equal(
  rotated180,
  "https://res.cloudinary.com/demo/image/upload/a_180/v1700000000/products/item.jpg",
);

const unrotated = rotateCloudinaryMediaUrl(rotated180!, 0);
assert.equal(unrotated, source);

const optimized = "https://res.cloudinary.com/demo/video/upload/f_auto,q_auto/v1700000000/videos/clip.mp4";
assert.equal(
  rotateCloudinaryMediaUrl(optimized, 270),
  "https://res.cloudinary.com/demo/video/upload/f_auto,q_auto,a_270/v1700000000/videos/clip.mp4",
);
assert.equal(isCloudinaryMediaUrl("https://example.com/item.jpg"), false);
assert.equal(isCloudinaryMediaUrl("https://evilcloudinary.com/upload/item.jpg"), false);
assert.equal(rotateCloudinaryMediaUrl("https://example.com/item.jpg", 90), null);

console.log("cloudinary-media.test passed");
