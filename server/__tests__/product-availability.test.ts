import assert from "node:assert/strict";
import {
  getPreOrderDeliveryEstimate,
  getProductAvailabilityType,
  isPreOrderProduct,
  validateProductAvailabilityFields,
} from "../../shared/productAvailability";

assert.equal(validateProductAvailabilityFields({}, true), "Select whether this product is instant or pre-order.");
assert.equal(validateProductAvailabilityFields({ availabilityType: "backorder" }), "Product availability must be instant or pre-order.");
assert.equal(validateProductAvailabilityFields({ availabilityType: "pre_order" }), "Add a clear pre-order delivery estimate of at least 10 characters.");
assert.equal(validateProductAvailabilityFields({ availabilityType: "pre_order", preOrderDeliveryTime: "2 weeks" }), "Add a clear pre-order delivery estimate of at least 10 characters.");
assert.equal(validateProductAvailabilityFields({ availabilityType: "pre_order", preOrderDeliveryTime: "Usually 2–3 weeks to Ghana" }), null);
assert.equal(validateProductAvailabilityFields({}), null, "legacy products remain instant by default");
assert.equal(getProductAvailabilityType({}), "instant");
assert.equal(isPreOrderProduct({ availabilityType: "pre_order" }), true);
assert.equal(getPreOrderDeliveryEstimate({ preOrderDeliveryTime: "  2-3 weeks  " }), "2-3 weeks");
console.log("product-availability.test passed");
