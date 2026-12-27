export function getStorePatchAccessError(
  role: string,
  patch: Record<string, unknown>,
): { status: number; message: string } | null {
  if (Object.prototype.hasOwnProperty.call(patch, "deletedAt")) {
    return { status: 400, message: "Store archival can only be changed through the store removal action." };
  }

  if (
    role === "seller" &&
    ["isActive", "isApproved", "ownerSuperAdminId", "primarySellerId"].some((field) =>
      Object.prototype.hasOwnProperty.call(patch, field),
    )
  ) {
    return { status: 403, message: "Sellers cannot change store ownership, approval, or status." };
  }

  return null;
}
