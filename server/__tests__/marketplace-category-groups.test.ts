import assert from "node:assert/strict";
import { buildMarketplaceCategoryCollections } from "../../client/src/lib/marketplaceCategoryGroups";

const categories = [
  { id: "dress", name: "Evening Dresses", storeTypes: ["clothing"] },
  { id: "casual", name: "Casual Wear", storeTypes: ["clothing"] },
  { id: "men", name: "Men’s Clothing", storeTypes: ["clothing"] },
  { id: "abaya", name: "Abayas & Hijabs", storeTypes: ["clothing"] },
  { id: "kids", name: "Kids & Baby", storeTypes: ["clothing"] },
  { id: "shoe", name: "Footwear", storeTypes: ["clothing"] },
  { id: "bag", name: "Bags & Accessories", storeTypes: ["clothing"] },
  { id: "women-bag", name: "Women’s Accessories", storeTypes: ["clothing"] },
  { id: "makeup", name: "Halal Makeup", storeTypes: ["beauty_cosmetics"] },
  { id: "hair", name: "Haircare", storeTypes: ["beauty_cosmetics"] },
  { id: "electronics", name: "Electronics", storeTypes: ["electronics"] },
];
const productCounts: Record<string, number> = { dress: 3, casual: 2, men: 1, abaya: 4, shoe: 5, makeup: 2, electronics: 1 };
const groups = buildMarketplaceCategoryCollections(categories, (category) => productCounts[category.id] || 0);

assert.deepEqual(
  groups.filter((group) => group.isFashion).map((group) => group.name),
  ["Women’s Fashion", "Men’s Fashion", "Modest & Traditional", "Kids & Baby", "Shoes & Footwear", "Bags & Accessories"],
  "clothing subcategories collapse into at most six major groups",
);
assert.ok(
  groups.find((group) => group.key === "bags-accessories")?.categories.some((category) => category.id === "women-bag"),
  "women's accessories are grouped with accessories, not women's clothing",
);
const beauty = groups.find((group) => group.isBeauty);
assert.ok(beauty, "beauty appears when at least one subcategory has products");
assert.deepEqual(beauty.categories.map((category) => category.id), ["makeup"], "empty beauty subcategories remain hidden");
assert.equal(groups.find((group) => group.name === "Electronics")?.isMajor, false, "other store categories remain individually browseable");

const noBeauty = buildMarketplaceCategoryCollections(
  categories.filter((category) => category.storeTypes[0] === "beauty_cosmetics"),
  () => 0,
);
assert.equal(noBeauty.length, 0, "beauty is hidden until a product is available");
console.log("marketplace-category-groups.test passed");
