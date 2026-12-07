import type { FieldErrors } from "react-hook-form";

/** Plain first problem from a form, so a save never fails silently. */
export function firstFormError(errors: FieldErrors<any>): string {
  const names: Record<string, string> = { name: "Product name", description: "Description", price: "Price", costPrice: "Original price", stock: "Stock", images: "Photos", video: "Video", categoryId: "Category", sellerId: "Seller" };
  for (const [key, err] of Object.entries(errors || {})) {
    const msg = (err as any)?.message || (Array.isArray(err) ? "Check this field" : "");
    if (msg) return `${names[key] || key}: ${msg}`;
  }
  return "Check the form and try again.";
}
