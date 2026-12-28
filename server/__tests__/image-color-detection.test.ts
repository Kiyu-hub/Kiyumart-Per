import assert from "node:assert/strict";
import { nameColorFromRgb } from "../../client/src/lib/imageColorDetection";

assert.equal(nameColorFromRgb(18, 18, 18), "Black");
assert.equal(nameColorFromRgb(245, 245, 245), "White");
assert.equal(nameColorFromRgb(220, 32, 32), "Red");
assert.equal(nameColorFromRgb(35, 95, 220), "Blue");
assert.equal(nameColorFromRgb(25, 180, 90), "Green");

console.log("image-color-detection.test passed");
