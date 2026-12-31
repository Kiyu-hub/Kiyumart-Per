export const GROUP_ACCESS: Record<string, readonly string[]> = {
  staff: ["super_admin", "admin", "agent", "pickup_agent"],
  sellers: ["super_admin", "admin", "agent", "pickup_agent", "seller"],
  riders: ["super_admin", "rider"],
};

export function canAccessGroupRole(role: string, group: string, sellerChatEnabled = true): boolean {
  if (group === "sellers" && role === "seller" && !sellerChatEnabled) return false;
  return GROUP_ACCESS[group]?.includes(role) ?? false;
}
