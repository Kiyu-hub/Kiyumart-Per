import assert from "node:assert/strict";
import { getDetectedColorGroups } from "../../client/src/lib/productColorInventory";

const photos = ["photo-1", "photo-2", "photo-3", "photo-4"];
const suggestions = {
  "photo-1": { name: "Black", hex: "#000000" },
  "photo-2": { name: "black", hex: "#101010" },
  "photo-3": { name: "Blue", hex: "#0000ff" },
  "photo-4": null,
};

const groups = getDetectedColorGroups(photos, suggestions, {
  "photo-3": "Navy",
  "photo-4": "  ",
});

assert.deepEqual(groups, [
  { key: "black", name: "Black", images: ["photo-1", "photo-2"] },
  { key: "navy", name: "Navy", images: ["photo-3"] },
]);

console.log("product-color-inventory.test passed");
