/**
 * Phone seller menu — a slide-out drawer used on the seller dashboard and on every
 * seller page (via DashboardLayout). Items and visibility rules mirror the desktop
 * DashboardSidebar "seller" menu. Type 1 styling: white, thin lines, teal for the
 * selected page.
 */
import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
export const SELLER_TEAL = "#00796B";

export const SELLER_ICONS = {
  home: <><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
  package: <><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></>,
  bag: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  grid: <><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></>,
  image: <><rect width="18" height="18" x="3" y="3" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></>,
  tag: <><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" /></>,
  megaphone: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  truck: <><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></>,
  star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
  wallet: <><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>,
  settings: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  message: <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />,
  chat: <><path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" /><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" /></>,
  headphones: <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />,
  bulb: <><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /><path d="M9 18h6" /><path d="M10 22h4" /></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" /></>,
  cart: <><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></>,
  heart: <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />,
  store: <><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" /><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" /><path d="M2 7h20" /></>,
  x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  menu: <><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></>,
  chev: <path d="m9 18 6-6-6-6" />,
};

export function SellerIcon({ d, size = 22, color = "currentColor", w = 1.8 }: { d: ReactNode; size?: number; color?: string; w?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>{d}</svg>;
}

export type SellerMenuItem = { id: string; label: string; icon: ReactNode; to: string; badge?: string };
export type SellerMenuGroup = { title: string; items: SellerMenuItem[] };

export function useSellerUnreadCount() {
  const { user } = useAuth();
  const { data = 0 } = useQuery<number>({
    queryKey: ["/api/notifications/unread-count", (user as any)?.id || "anonymous"],
    queryFn: async () => {
      const res = await fetch("/api/notifications/unread-count", { credentials: "include", cache: "no-store" });
      if (!res.ok) return 0;
      const n = Number((await res.json())?.count ?? 0);
      return Number.isFinite(n) ? n : 0;
    },
    enabled: !!(user as any)?.id,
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
    { id: "orders", label: "Orders", icon: i.package, to: "/seller/orders", badge: opts?.pendingOrders ? String(opts.pendingOrders) : undefined },
    { id: "products", label: "My Products", icon: i.bag, to: "/seller/products" },
    { id: "categories", label: "Categories", icon: i.grid, to: "/seller/categories" },
    { id: "media-library", label: "Media Library", icon: i.image, to: "/seller/media-library" },
    { id: "coupons", label: "Coupons", icon: i.tag, to: "/seller/coupons" },
    { id: "promotions", label: "Promotions", icon: i.megaphone, to: "/seller/promotions" },
    { id: "deliveries", label: "Deliveries", icon: i.truck, to: "/seller/deliveries" },
    { id: "reviews", label: "Ratings & Reviews", icon: i.star, to: "/seller/reviews" },
  ].filter((r) => {
    if (r.id === "media-library") return on(["products.create", "products.edit"]);
    if (r.id === "products") return on(["products.create", "products.edit", "products.delete"]);
    if (r.id === "categories") return on("categories.manage");
    if (r.id === "orders") return on("orders.view");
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
    { id: "notifications", label: "Notifications", icon: i.bell, to: "/seller/notifications", badge: unread ? String(unread > 99 ? "99+" : unread) : undefined },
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
    { id: "my-wishlist", label: "My Wishlist", icon: i.heart, to: "/wishlist" },
  ];

  // Deactivated seller accounts only get Support (same as desktop).
  if ((user as any)?.role === "seller" && (user as any)?.isActive === false) {
    return [{ title: "", items: [{ id: "support", label: "Support", icon: i.headphones, to: "/support" }] }];
  }
  return [
    { title: "", items: [{ id: "dashboard", label: "Dashboard", icon: i.home, to: "/seller" }] },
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
  const map: [string, string][] = [
    ["/seller/orders", "orders"], ["/seller/products", "products"], ["/seller/categories", "categories"],
    ["/seller/media-library", "media-library"], ["/seller/coupons", "coupons"], ["/seller/promotions", "promotions"],
    ["/seller/deliveries", "deliveries"], ["/seller/reviews", "reviews"], ["/seller/payment-setup", "payment-setup"],
    ["/seller/analytics", "analytics"], ["/seller/settings", "settings"], ["/seller/notifications", "notifications"],
    ["/seller/messages", "messages"], ["/support", "support"], ["/seller-chat", "seller-chat"], ["/suggestions", "suggestions"],
    ["/referral", "referral"], ["/cart", "my-cart"], ["/orders", "my-purchases"], ["/wishlist", "my-wishlist"],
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
  const { data: store } = useQuery<any>({ queryKey: ["/api/stores/my-store"], enabled: open && (user as any)?.role === "seller" });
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
                    onClick={() => { onClose(); if (!active) navigate(it.to); }}
                    style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 14, height: 48, padding: "0 18px 0 20px", border: "none", background: "transparent", color: active ? SELLER_TEAL : p.ink, font: `${active ? 700 : 500} 15px ${F}`, cursor: "pointer", textAlign: "left" }}>
                    {active && <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: "0 3px 3px 0", background: SELLER_TEAL }} />}
                    <SellerIcon d={it.icon} size={21} color={active ? SELLER_TEAL : "currentColor"} />
                    <span style={{ flex: 1 }}>{it.label}</span>
                    {it.badge && <span style={{ minWidth: 22, height: 22, padding: "0 7px", borderRadius: 11, border: `1px solid ${SELLER_TEAL}`, color: SELLER_TEAL, font: `700 12px ${F}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}>{it.badge}</span>}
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
