import assert from "node:assert/strict";
import test from "node:test";
import { toPublicProduct, toPublicProductVariant } from "./publicProducts";

test("public product projection omits seller-only pricing and internal fields", () => {
  const product = toPublicProduct({
    id: "product-1",
    name: "Product",
    price: "100.00",
    costPrice: "55.00",
    payoutDetails: { mobileNumber: "0550000000" },
    dynamicFields: {
      archived: true,
      devSeed: true,
      internalSupplierNotes: "private",
      costPrice: "55.00",
      storeSpecific: { material: "Cotton", sku: "INTERNAL-1", costPrice: "55.00" },
      variantSummary: [{ id: "variant-1", color: "Blue", size: "M", stock: 3, originalStock: 8, sku: "INTERNAL-2" }],
    },
  });

  test("public product variant projection omits SKU and original stock", () => {
    assert.deepEqual(
      toPublicProductVariant({
        id: "variant-1",
        productId: "product-1",
        color: "Blue",
        size: "M",
        stock: 3,
        originalStock: 8,
        sku: "INTERNAL-2",
      }),
      {
        id: "variant-1",
        productId: "product-1",
        color: "Blue",
        size: "M",
        stock: 3,
      },
    );
  });

  assert.equal(product.costPrice, undefined);
  assert.equal(product.payoutDetails, undefined);
  assert.deepEqual(product.dynamicFields, {
    storeSpecific: { material: "Cotton" },
    variantSummary: [{ id: "variant-1", color: "Blue", size: "M", stock: 3 }],
  });
});
