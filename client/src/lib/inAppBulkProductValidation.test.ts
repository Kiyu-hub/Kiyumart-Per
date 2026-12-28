import assert from "node:assert/strict";
import test from "node:test";
import { validateInAppProductDraft, type InAppProductDraft } from "./inAppBulkProductValidation";

const validDraft = (overrides: Partial<InAppProductDraft> = {}): InAppProductDraft => ({
  id: "draft-1",
  name: "Cotton shirt",
  description: "Lightweight cotton shirt.",
  price: "120.00",
  costPrice: "",
  stock: "12",
  discount: "0",
  deliveryDuration: "2-4 business days",
  categoryId: "",
  images: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
  tags: "",
  availabilityType: "instant",
  preOrderDeliveryTime: "",
  storeSpecific: { genderCategory: ["Women"] },
  ...overrides,
});

test("in-app bulk validation accepts a complete product with required store fields", () => {
  assert.deepEqual(
    validateInAppProductDraft(validDraft(), [
      { name: "genderCategory", label: "Audience", type: "multiselect", required: true },
    ]),
    [],
  );
});

test("in-app bulk validation catches missing photos and required store fields", () => {
  const errors = validateInAppProductDraft(
    validDraft({ images: [], storeSpecific: {} }),
    [{ name: "genderCategory", label: "Audience", type: "multiselect", required: true }],
  );

  assert.ok(errors.includes("Add at least three product photos."));
  assert.ok(errors.includes("Audience is required."));
});

test("in-app bulk validation requires a useful estimate for pre-orders", () => {
  const errors = validateInAppProductDraft(validDraft({
    availabilityType: "pre_order",
    preOrderDeliveryTime: "Soon",
  }));

  assert.ok(errors.includes("Add a pre-order delivery estimate of at least 10 characters."));
});
