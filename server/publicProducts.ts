const PUBLIC_PRODUCT_FIELDS = [
  "id",
  "sellerId",
  "storeId",
  "name",
  "description",
  "categoryId",
  "category",
  "categoryName",
  "price",
  "costPrice",
  "discount",
  "wholesaleEnabled",
  "wholesaleMinQuantity",
  "stock",
  "images",
  "video",
  "videoDuration",
  "modelUrl",
  "modelUrlIos",
  "modelPoster",
  "tags",
  "deliveryDuration",
  "slug",
  "isActive",
  "ratings",
  "totalRatings",
  "createdAt",
  "updatedAt",
  "storeName",
] as const;

const PUBLIC_DYNAMIC_FIELDS = [
  "storeType",
  "storeSpecific",
  "variantSummary",
  "availabilityType",
  "preOrderDeliveryTime",
  "sizeGuide",
  "measurementGuide",
  "homepageFeatured",
  "homepageNewArrival",
] as const;

function publicDynamicFields(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};

  for (const key of PUBLIC_DYNAMIC_FIELDS) {
    const field = source[key];
    if (field === undefined) continue;

    if (key === "storeSpecific" && field && typeof field === "object" && !Array.isArray(field)) {
      const storeSpecific = { ...(field as Record<string, unknown>) };
      delete storeSpecific.sku;
      delete storeSpecific.costPrice;
      result[key] = storeSpecific;
    } else if (key === "variantSummary" && Array.isArray(field)) {
      result[key] = field.map((variant) => {
        if (!variant || typeof variant !== "object" || Array.isArray(variant)) return {};
        const sourceVariant = variant as Record<string, unknown>;
        const sanitizedVariant: Record<string, unknown> = {};
        for (const variantKey of ["id", "color", "size", "images", "image", "stock"]) {
          if (sourceVariant[variantKey] !== undefined) sanitizedVariant[variantKey] = sourceVariant[variantKey];
        }
        return sanitizedVariant;
      });
    } else {
      result[key] = field;
    }
  }

  return result;
}

export function toPublicProduct(product: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of PUBLIC_PRODUCT_FIELDS) {
    if (product[key] !== undefined) result[key] = product[key];
  }
  const dynamicFields = publicDynamicFields(product.dynamicFields);
  if (dynamicFields) result.dynamicFields = dynamicFields;
  return result;
}

export function toPublicProductVariant(variant: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of ["id", "productId", "color", "size", "images", "image", "stock", "priceAdjustment", "displayOrder", "isDefault"]) {
    if (variant[key] !== undefined) result[key] = variant[key];
  }
  return result;
}
