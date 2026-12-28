export function getStorePatchAccessError(
  role: string,
  patch: Record<string, unknown>,
): { status: number; message: string } | null {
  if (Object.prototype.hasOwnProperty.call(patch, "deletedAt")) {
    return { status: 400, message: "Store archival can only be changed through the store removal action." };
  }

  if (role === "seller") {
    const sellerEditableFields = new Set([
      "name",
      "description",
      "banner",
      "logo",
      "brandingConfig",
      "socialLinks",
    ]);
    const restrictedField = Object.keys(patch).find((field) => !sellerEditableFields.has(field));
    if (restrictedField) {
      return { status: 403, message: "Sellers may only update store profile, branding, and social links." };
    }
  }

  return null;
}
