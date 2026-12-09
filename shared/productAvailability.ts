export const PRODUCT_AVAILABILITY_TYPES = ["instant", "pre_order"] as const;
export type ProductAvailabilityType = typeof PRODUCT_AVAILABILITY_TYPES[number];

type DynamicProductFields = Record<string, unknown>;

function toDynamicFields(value: unknown): DynamicProductFields {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as DynamicProductFields
    : {};
}

function isAvailabilityType(value: unknown): value is ProductAvailabilityType {
  return PRODUCT_AVAILABILITY_TYPES.some((type) => type === value);
}

export function getProductAvailabilityType(value: unknown): ProductAvailabilityType {
  return toDynamicFields(value).availabilityType === "pre_order" ? "pre_order" : "instant";
}

export function isPreOrderProduct(value: unknown): boolean {
  return getProductAvailabilityType(value) === "pre_order";
}

export function getPreOrderDeliveryEstimate(value: unknown): string {
  const estimate = toDynamicFields(value).preOrderDeliveryTime;
  return typeof estimate === "string" ? estimate.trim() : "";
}

export function validateProductAvailabilityFields(
  value: unknown,
  requireExplicitType = false,
): string | null {
  const fields = toDynamicFields(value);
  const availabilityType = fields.availabilityType;

  if (requireExplicitType && !isAvailabilityType(availabilityType)) {
    return "Select whether this product is instant or pre-order.";
  }
  if (
    availabilityType !== undefined &&
    availabilityType !== null &&
    availabilityType !== "" &&
    !isAvailabilityType(availabilityType)
  ) {
    return "Product availability must be instant or pre-order.";
  }
  if (
    availabilityType === "pre_order" &&
    getPreOrderDeliveryEstimate(fields).length < 10
  ) {
    return "Add a clear pre-order delivery estimate of at least 10 characters.";
  }

  return null;
}
