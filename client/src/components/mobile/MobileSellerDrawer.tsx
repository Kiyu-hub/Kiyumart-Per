/**
 * Phone seller menu — a slide-out drawer used on the seller dashboard and on every
 * seller page (via DashboardLayout). Items and visibility rules mirror the desktop
 * DashboardSidebar "seller" menu. Type 1 styling: white, thin lines, teal for the
 * selected page.
 */
import { countBadgeStyle } from "@/components/mobile/CountBadge";
import { unreadCountQuery } from "@/lib/unreadCount";
import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { isSellerPageOn, sellerPageIdForMenuItem } from "@/lib/sellerPages";
import {
  LayoutDashboard, PackageCheck, ShoppingBag, Package, Grid3x3, ImagePlus, Tag, Truck, Star, DollarSign, BarChart3, Settings, Bell,
  MessageSquare, MessagesSquare, Headphones, Lightbulb, Gift, ShoppingCart, Heart, Store, X, Menu, ChevronRight, type LucideIcon, Scissors } from "lucide-react";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
export const SELLER_TEAL = "#00796B";

/** The same lucide icons the desktop seller sidebar uses (DashboardSidebar). */
export const SELLER_ICONS = {
  home: LayoutDashboard,
  orders: ShoppingBag,
  package: Package,
  bag: ShoppingBag,
  grid: Grid3x3,
  image: ImagePlus,
  tag: Tag,
  megaphone: Tag,
  truck: Truck,
  star: Star,
  wallet: DollarSign,
  chart: BarChart3,
  settings: Settings,
  bell: Bell,
  message: MessageSquare,
  chat: MessagesSquare,
  headphones: Headphones,
  bulb: Lightbulb,
  gift: Gift,
  cart: ShoppingCart,
  heart: Heart,
  store: Store,
  x: X,
  menu: Menu,
  chev: ChevronRight,
} as const;

export type IconSource = ReactNode | LucideIcon;
const isComponent = (d: unknown): d is LucideIcon =>
  typeof d === "function" || (!!d && typeof d === "object" && "render" in (d as object));

export function SellerIcon({ d, size = 22, color = "currentColor", w = 1.8 }: { d: IconSource; size?: number; color?: string; w?: number }) {
  if (isComponent(d)) {
    const C = d;
    return <C size={size} color={color} strokeWidth={w} aria-hidden="true" style={{ flexShrink: 0 }} />;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>{d}</svg>;
}

export type SellerMenuItem = { id: string; label: string; icon: IconSource; to: string; badge?: string };
export type SellerMenuGroup = { title: string; items: SellerMenuItem[] };

export function useSellerUnreadCount() {
  const { user } = useAuth();
  const { data = 0 } = useQuery({
    ...unreadCountQuery((user as any)?.id),
    refetchInterval: 15000,
  });
  return data;
}

/** Seller menu with the same visibility rules as DashboardSidebar (role "seller"). */
export function useSellerMenu(opts?: { pendingOrders?: number; needsPayoutSetup?: boolean }): SellerMenuGroup[] {
  const { user } = useAuth();
  const { isExternalRiderSystemEnabled, isMultiVendor, allowSellerDirectSupportMessages, suggestionsEnabled } = usePlatformSettings();
  const unread = useSellerUnreadCount();
  const features = ((user as any)?.roleFeatures || {}) as Record<string, boolean>;
  const on = (gate: string | string[]) => (Array.isArray(gate) ? gate.some((k) => features[k] !== false) : features[gate] !== false);
  const i = SELLER_ICONS;

  const sell: SellerMenuItem[] = [
    { id: "orders", label: "Orders", icon: i.orders, to: "/seller/orders", badge: opts?.pendingOrders ? String(opts.pendingOrders) : undefined },
    { id: "verify-pickup", label: "Verify Pickup", icon: PackageCheck, to: "/seller/verify-pickup" },
    { id: "products", label: "My Products", icon: i.package, to: "/seller/products" },
    { id: "categories", label: "Categories", icon: i.grid, to: "/seller/categories" },
    { id: "media-library", label: "Media Library", icon: i.image, to: "/seller/media-library" },
    { id: "coupons", label: "Coupons", icon: i.tag, to: "/seller/coupons" },
    { id: "custom-orders", label: "Custom orders", icon: Scissors, to: "/seller/custom-orders" },
    { id: "wholesale-quotes", label: "Wholesale quotes", icon: PackageCheck, to: "/seller/wholesale-quotes" },
    { id: "promotions", label: "Promotions", icon: i.megaphone, to: "/seller/promotions" },
    { id: "deliveries", label: "Deliveries", icon: i.truck, to: "/seller/deliveries" },
    { id: "reviews", label: "Ratings & Reviews", icon: i.star, to: "/seller/reviews" },
  ].filter((r) => {
    if (r.id === "media-library") return on(["products.create", "products.edit"]);
    if (r.id === "products") return on(["products.create", "products.edit", "products.delete"]);
    if (r.id === "categories") return on("categories.manage");
    if (r.id === "orders") return on("orders.view");
    if (r.id === "verify-pickup") return on("orders.manage");
    if (r.id === "coupons") return on("promotions.manage");
    if (r.id === "promotions") return features["promotions.manage"] !== false && isMultiVendor;
    if (r.id === "deliveries") return features["deliveries.view"] !== false && !isExternalRiderSystemEnabled;
    if (r.id === "reviews") return on("reviews.manage");
    return true;
  });
  const money: SellerMenuItem[] = [
    { id: "payment-setup", label: "Payment Setup", icon: i.wallet, to: "/seller/payment-setup", badge: opts?.needsPayoutSetup ? "Set up" : undefined },
    { id: "analytics", label: "Analytics", icon: i.chart, to: "/seller/analytics" },
  ].filter((r) => (r.id === "payment-setup" ? on("payouts.request") : on("analytics.view")));
  const shop: SellerMenuItem[] = [
    { id: "settings", label: "Settings", icon: i.settings, to: "/seller/settings" },
    { id: "notifications", label: "Notifications", icon: i.bell, to: "/seller/notifications", badge: unread ? String(unread > 9 ? "9+" : unread) : undefined },
    { id: "messages", label: "Messages", icon: i.message, to: "/seller/messages" },
    { id: "support", label: "Support", icon: i.headphones, to: "/support" },
    { id: "seller-chat", label: "Seller Chat", icon: i.chat, to: "/seller-chat" },
    { id: "suggestions", label: "Suggestions", icon: i.bulb, to: "/suggestions" },
    { id: "referral", label: "Referral", icon: i.gift, to: "/referral" },
  ].filter((r) => {
    if (r.id === "messages") return features["messages.view"] !== false && allowSellerDirectSupportMessages;
    if (r.id === "support") return features["support.view"] !== false && !allowSellerDirectSupportMessages;
    if (r.id === "suggestions") return suggestionsEnabled;
    return true;
  });
  const personal: SellerMenuItem[] = [
    { id: "my-cart", label: "Shopping Cart", icon: i.cart, to: "/cart" },
    { id: "my-purchases", label: "My Purchases", icon: i.bag, to: "/orders" },
    { id: "my-custom-orders", label: "My Custom Orders", icon: Scissors, to: "/custom-orders" },
    { id: "my-wholesale-quotes", label: "My Wholesale Quotes", icon: PackageCheck, to: "/wholesale-quotes" },
    { id: "my-wishlist", label: "My Wishlist", icon: i.heart, to: "/wishlist" },
  ];

  // Pages the super admin switched off for sellers (Permissions → Seller Pages).
  const pageOn = (r: SellerMenuItem) => isSellerPageOn(user as any, sellerPageIdForMenuItem(r.id));
  for (const list of [sell, money, shop, personal]) {
    for (let k = list.length - 1; k >= 0; k--) if (!pageOn(list[k])) list.splice(k, 1);
  }

  // Deactivated seller accounts only get Support (same as desktop).
  if ((user as any)?.role === "seller" && (user as any)?.isActive === false) {
    return [{ title: "", items: [{ id: "support", label: "Support", icon: i.headphones, to: "/support" }] }];
  }
  return [
    {
      title: "",
      items: [
        { id: "dashboard", label: "Dashboard", icon: i.home, to: "/seller" },
        { id: "shop", label: "Shop", icon: i.store, to: "/seller/store-profile" },
      ],
    },
    { title: "Sell", items: sell },
    { title: "Money", items: money },
    { title: "Shop and support", items: shop },
    { title: "My shopping", items: personal },
  ].filter((g) => g.items.length > 0);
}

/** Which menu item a path belongs to. */
export function sellerMenuIdForPath(path: string): string {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/seller" || p === "/seller/dashboard") return "dashboard";
  if (p.startsWith("/sellers/")) return "shop";
  const map: [string, string][] = [
    ["/seller/orders", "orders"], ["/seller/verify-pickup", "verify-pickup"], ["/seller/products", "products"], ["/seller/categories", "categories"],
    ["/seller/media-library", "media-library"], ["/seller/coupons", "coupons"], ["/seller/custom-orders", "custom-orders"], ["/seller/wholesale-quotes", "wholesale-quotes"], ["/seller/promotions", "promotions"],
    ["/seller/deliveries", "deliveries"], ["/seller/reviews", "reviews"], ["/seller/payment-setup", "payment-setup"],
    ["/seller/analytics", "analytics"], ["/seller/settings", "settings"], ["/seller/notifications", "notifications"],
    ["/seller/messages", "messages"], ["/support", "support"], ["/seller-chat", "seller-chat"], ["/suggestions", "suggestions"],
    ["/referral", "referral"], ["/cart", "my-cart"], ["/orders", "my-purchases"], ["/custom-orders", "my-custom-orders"], ["/wholesale-quotes", "my-wholesale-quotes"], ["/wishlist", "my-wishlist"],
  ];
  return map.find(([prefix]) => p === prefix || p.startsWith(prefix + "/"))?.[1] || "";
}

function palette(dark: boolean) {
  return dark
    ? { bg: "#151515", ink: "#F2F2F2", soft: "#A8A8A8", faint: "#7A7A7A", line: "#262626", border: "#333333" }
    : { bg: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", faint: "#8A8A8A", line: "#EFEFEF", border: "#E3E3E3" };
}

export function MobileSellerDrawer({ open, onClose, pendingOrders, needsPayoutSetup }: {
  open: boolean; onClose: () => void; pendingOrders?: number; needsPayoutSetup?: boolean;
}) {
  const [location, navigate] = useLocation();
  const { user } = useAuth();
  const groups = useSellerMenu({ pendingOrders, needsPayoutSetup });
  const { data: store, refetch: refetchStore } = useQuery<any>({
    queryKey: ["/api/stores/my-store"],
    enabled: open && (user as any)?.role === "seller",
  });
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = palette(dark);
  const activeId = sellerMenuIdForPath(location);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  const shopName = store?.name || (user as any)?.storeName || (user as any)?.name || "My shop";
  const logo = store?.logo || null;
  const navigateToMenuItem = async (item: { id: string; to: string }, active: boolean) => {
    if (active) {
      onClose();
      return;
    }
    if (item.id === "shop") {
      const currentStore = store || (await refetchStore()).data;
      onClose();
      navigate(currentStore?.id ? `/sellers/${encodeURIComponent(String(currentStore.id))}` : "/seller/store-profile");
      return;
    }
    onClose();
    navigate(item.to);
  };

  return (
    <>
      <div onClick={onClose} aria-hidden="true"
        style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.42)", opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none", transition: "opacity .22s ease" }} />
      <nav aria-label="Seller menu" aria-hidden={!open} data-testid="mobile-seller-drawer"
        style={{ position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 10001, width: "min(320px, 86vw)", background: p.bg, color: p.ink, fontFamily: F,
          transform: open ? "translateX(0)" : "translateX(-102%)", transition: "transform .26s cubic-bezier(.25,.46,.45,.94)",
          boxShadow: open ? "0 0 40px rgba(0,0,0,.18)" : "none", display: "flex", flexDirection: "column", visibility: open ? "visible" : "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "max(16px, env(safe-area-inset-top, 0px)) 14px 16px 18px", borderBottom: `1px solid ${p.line}` }}>
          {logo
            ? <img src={logo} alt="" style={{ width: 44, height: 44, borderRadius: 22, objectFit: "cover", border: `1px solid ${p.border}` }} />
            : <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 22, background: SELLER_TEAL, color: "#fff", display: "grid", placeItems: "center", font: `700 18px ${F}` }}>{String(shopName).charAt(0).toUpperCase()}</span>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{shopName}</div>
            <div style={{ fontSize: 12.5, color: p.soft, marginTop: 2 }}>Seller dashboard</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu"
            style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
            <SellerIcon d={SELLER_ICONS.x} size={22} w={2} />
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "8px 0 16px" }}>
          {groups.map((g, gi) => (
            <div key={g.title || gi} style={{ paddingTop: g.title ? 14 : 4 }}>
              {g.title && <div style={{ fontSize: 12, fontWeight: 600, color: p.faint, padding: "0 20px 4px", letterSpacing: 0.2 }}>{g.title}</div>}
              {g.items.map((it) => {
                const active = it.id === activeId;
                return (
                  <button key={it.id} type="button" aria-current={active ? "page" : undefined} data-testid={`m-seller-drawer-${it.id}`}
                    onClick={() => { void navigateToMenuItem(it, active); }}
                    style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 14, height: 48, padding: "0 18px 0 20px", border: "none", background: "transparent", color: active ? SELLER_TEAL : p.ink, font: `${active ? 700 : 500} 15px ${F}`, cursor: "pointer", textAlign: "left" }}>
                    {active && <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: "0 3px 3px 0", background: SELLER_TEAL }} />}
                    <SellerIcon d={it.icon} size={21} color={active ? SELLER_TEAL : "currentColor"} />
                    <span style={{ flex: 1 }}>{it.label}</span>
                    {it.badge && (/^\d+\+?$/.test(it.badge)
                      ? <span style={countBadgeStyle()}>{it.badge}</span>
                      : <span style={{ minWidth: 22, height: 22, padding: "0 7px", borderRadius: 11, border: `1px solid ${SELLER_TEAL}`, color: SELLER_TEAL, font: `700 12px ${F}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}>{it.badge}</span>)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div style={{ borderTop: `1px solid ${p.line}`, padding: "10px 0 calc(10px + env(safe-area-inset-bottom, 0px))" }}>
          <button type="button" onClick={() => { onClose(); navigate("/"); }}
            style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, height: 48, padding: "0 20px", border: "none", background: "transparent", color: p.ink, font: `500 15px ${F}`, cursor: "pointer" }}>
            <SellerIcon d={SELLER_ICONS.store} size={21} /> Back to KiyuMart
          </button>
        </div>
      </nav>
    </>
  );
}

export default MobileSellerDrawer;
