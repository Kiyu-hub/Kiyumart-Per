/**
 * Seller pages the super admin can switch on or off for all sellers
 * (Permissions → Seller role → "Seller Pages"). Stored as role features
 * ("sellerPages.<id>"). Missing means ON, so nothing disappears until the
 * super admin turns a page off.
 *
 * Basic pages are always shown and are not listed here: Dashboard, Shop,
 * Orders, My Products, Payment Setup, Analytics, Settings, Notifications,
 * Messages / Support.
 */
export const SELLER_PAGE_OPTIONS = [
  { id: "categories", label: "Categories", description: "Request and view product categories" },
  { id: "media-library", label: "Media Library", description: "Upload and reuse product photos" },
  { id: "coupons", label: "Coupons", description: "Create discount codes for buyers" },
  { id: "promotions", label: "Promotions", description: "Pay to feature the shop or a product" },
  { id: "deliveries", label: "Deliveries", description: "Follow rider deliveries (internal rider mode only)" },
  { id: "reviews", label: "Ratings & Reviews", description: "See and reply to buyer reviews" },
  { id: "seller-chat", label: "Seller Chat", description: "Group chat with other sellers and the team" },
  { id: "suggestions", label: "Suggestions", description: "Send ideas to the KiyuMart team" },
  { id: "referral", label: "Referral", description: "Invite others and earn rewards" },
  { id: "my-shopping", label: "My shopping", description: "Shopping Cart, My Purchases and My Wishlist in the seller menu" },
] as const;

export type SellerPageId = (typeof SELLER_PAGE_OPTIONS)[number]["id"];
export const sellerPageKey = (id: SellerPageId | string) => `sellerPages.${id}`;
export const SELLER_PAGE_KEYS = SELLER_PAGE_OPTIONS.map((o) => sellerPageKey(o.id));

const MY_SHOPPING_MENU_IDS = new Set(["my-cart", "my-purchases", "my-wishlist"]);

/** Menu item id → page switch id (null = a basic page that is always shown). */
export function sellerPageIdForMenuItem(menuId: string): SellerPageId | null {
  if (MY_SHOPPING_MENU_IDS.has(menuId)) return "my-shopping";
  return (SELLER_PAGE_OPTIONS.find((o) => o.id === menuId)?.id ?? null) as SellerPageId | null;
}

/** True unless the super admin switched this page off for sellers. Non-sellers are never affected. */
export function isSellerPageOn(user: { role?: string; roleFeatures?: Record<string, boolean> | null } | null | undefined, id: SellerPageId | null): boolean {
  if (!id || !user || user.role !== "seller") return true;
  return (user.roleFeatures || {})[sellerPageKey(id)] !== false;
}

/** Route path → page switch id, for the route guard. */
export function sellerPageIdForPath(path: string): SellerPageId | null {
  const p = path.split("?")[0].replace(/\/+$/, "");
  const map: Record<string, SellerPageId> = {
    "/seller/categories": "categories",
    "/seller/media-library": "media-library",
    "/seller/coupons": "coupons",
    "/seller/promotions": "promotions",
    "/seller/deliveries": "deliveries",
    "/seller/reviews": "reviews",
    "/seller-chat": "seller-chat",
    "/suggestions": "suggestions",
    "/referral": "referral",
  };
  return map[p] ?? null;
}
