import assert from "node:assert/strict";
import { priceInfo } from "../../client/src/components/mobile/FashionProductCard";

assert.deepEqual(priceInfo({ price: "100.00", discount: 20, costPrice: "140.00" }), {
  price: 80,
  disc: 43,
  was: 140,
});
assert.deepEqual(priceInfo({ price: "100.00", discount: 0, costPrice: "140.00" }), {
  price: 100,
  disc: 29,
  was: 140,
});
assert.deepEqual(priceInfo({ price: "100.00", discount: 100 }), {
  price: 100,
  disc: 0,
  was: null,
});

console.log("fashion-product-card-pricing.test passed");
