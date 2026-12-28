import assert from "node:assert/strict";
import { toAdminProductCatalog, type AdminProductCatalogSource } from "../adminProductCatalog";

const product = (id: string, isActive: boolean, archived = false): AdminProductCatalogSource => ({
  id,
  name: `Product ${id}`,
  description: null,
  video: null,
  price: "10.00",
  category: "clothing",
  stock: 5,
  images: [],
  isActive,
  sellerId: "seller-1",
  storeId: "store-1",
  dynamicFields: { archived },
});

const catalog = toAdminProductCatalog([
  product("visible", true),
  product("hidden", false),
  product("archived", false, true),
]);

assert.deepEqual(catalog.map((item) => [item.id, item.isActive]), [
  ["visible", true],
  ["hidden", false],
]);
assert.equal("dynamicFields" in catalog[0], false);

console.log("admin-product-catalog.test passed");
