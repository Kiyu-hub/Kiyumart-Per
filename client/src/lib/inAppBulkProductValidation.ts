export interface InAppProductDraft {
  id: string;
  name: string;
  description: string;
  price: string;
  costPrice: string;
  stock: string;
  discount: string;
  deliveryDuration: string;
  categoryId: string;
  images: string[];
  tags: string;
  availabilityType: "instant" | "pre_order";
  preOrderDeliveryTime: string;
  storeSpecific: Record<string, string | string[] | number>;
  error?: string;
}

export interface RequiredStoreProductField {
  name: string;
  label: string;
  type: string;
  required?: boolean;
}

export function validateInAppProductDraft(
  draft: InAppProductDraft,
  storeFields: RequiredStoreProductField[] = [],
): string[] {
  const errors: string[] = [];
  if (draft.name.trim().length < 3) errors.push("Product name must have at least 3 characters.");
  if (!draft.description.trim()) errors.push("Description is required.");
  if (!/^\d+(?:\.\d{1,2})?$/.test(draft.price) || Number(draft.price) <= 0) {
    errors.push("Enter a positive price with up to two decimal places.");
  }
  if (draft.costPrice && (!/^\d+(?:\.\d{1,2})?$/.test(draft.costPrice) || Number(draft.costPrice) < 0)) {
    errors.push("Original price must be zero or a positive amount with up to two decimals.");
  }
  if (!/^\d+$/.test(draft.stock)) errors.push("Stock must be a whole number of zero or more.");
  if (!/^\d+$/.test(draft.discount) || Number(draft.discount) > 100) {
    errors.push("Discount must be a whole number from 0 to 100.");
  }
  if (!draft.deliveryDuration.trim()) errors.push("Delivery duration is required.");
  if (draft.images.length < 3) errors.push("Add at least three product photos.");
  if (draft.images.length > 8) errors.push("A product can have up to eight photos.");
  if (draft.availabilityType === "pre_order" && draft.preOrderDeliveryTime.trim().length < 10) {
    errors.push("Add a pre-order delivery estimate of at least 10 characters.");
  }

  for (const field of storeFields) {
    if (!field.required) continue;
    const value = draft.storeSpecific[field.name];
    const missing = field.type === "multiselect"
      ? !Array.isArray(value) || value.length === 0
      : value === undefined || value === null || String(value).trim() === "";
    if (missing) errors.push(`${field.label} is required.`);
  }
  return errors;
}
