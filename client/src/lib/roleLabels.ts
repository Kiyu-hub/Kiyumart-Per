export function getRoleDisplayName(role?: string | null): string {
  const normalized = String(role || "").toLowerCase();

  switch (normalized) {
    case "super_admin":
      return "Super Admin";
    case "admin":
      return "Admin";
    case "seller":
      return "Seller";
    case "buyer":
      return "Buyer";
    case "rider":
      return "Rider";
    case "pickup_agent":
      return "Pickup Agent";
    case "agent":
      return "Customer Agent";
    case "support_agent":
      return "Support Agent";
    default:
      return normalized
        .split("_")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
  }
}

export function getCustomerFacingRoleLabel(role?: string | null): string {
  const normalized = String(role || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (["admin", "super_admin", "superadmin", "agent", "support_agent", "pickup_agent"].includes(normalized)) {
    return "Support Staff";
  }
  if (normalized === "seller") return "Seller";
  if (normalized === "rider") return "Delivery Partner";
  if (normalized === "buyer" || normalized === "customer") return "Customer";
  return getRoleDisplayName(normalized);
}

export function getDashboardRoleLabel(role?: string | null): string {
  if (["admin", "super_admin", "superadmin"].includes(String(role || "").toLowerCase().trim().replace(/[\s-]+/g, "_"))) {
    return "Support Staff Dashboard";
  }
  const base = getRoleDisplayName(role);
  return base ? `${base} Dashboard` : "Dashboard";
}
