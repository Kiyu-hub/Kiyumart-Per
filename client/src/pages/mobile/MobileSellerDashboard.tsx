/**
 * Phone seller dashboard — same features as the desktop Seller Dashboard
 * (SellerDashboardConnected + DashboardSidebar "seller" menu), in the approved
 * Type 1 style: white, thin grey borders, teal only for actions and highlights.
 *
 *  - Alerts: payout setup, store setup in progress, low stock, listing plan
 *  - The six desktop stat cards (earnings, action, pending / completed fulfilment,
 *    total orders, remaining stock) with the same breakdowns
 *  - Orders that need your action (same rule as desktop) → open order
 *  - Every sidebar section, with the same feature/platform gates
 */
import type { CSSProperties, ReactNode } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
const TEAL = "#00796B";

export interface SellerMetrics {
  totalRevenue: number;
  pendingDeliveryOrders: number;
  pendingPickupOrders: number;
  completedDeliveryOrders: number;
  completedPickupOrders: number;
  cancelledFulfillmentOrders: number;
  awaitingPaymentOrders: number;
  sellerOrdersCount: number;
  pendingOrders: number;
  remainingStockUnits: number;
}

export interface ActionOrder {
  id: string;
  orderNumber?: string;
  status: string;
  paymentStatus?: string | null;
  total: number;
  createdAt?: string;
  deliveryMethod?: string | null;
}

export interface TierNotice {
  title: string;
  text: string;
  action?: string; // button label; opens the upgrade modal
  tone: "info" | "warn";
}

export interface MobileSellerDashboardProps {
  shopName: string;
  logo?: string | null;
  storeId?: string | null;
  planLabel?: string | null;
  metrics: SellerMetrics;
  netEarnings: number | null;
  formatPrice: (n: number) => string;
  actionOrders: ActionOrder[];
  ordersLoading: boolean;
  needsPayoutSetup: boolean;
  storeMissing: boolean;
  refreshingStore: boolean;
  onRefreshStore: () => void;
  lowStock: { name: string; left: number }[];
  tierNotice: TierNotice | null;
  onUpgrade: () => void;
}

function palette(dark: boolean) {
  return dark
    ? { bg: "#121212", card: "#181818", ink: "#F2F2F2", soft: "#A8A8A8", faint: "#7A7A7A", line: "#262626", border: "#333333" }
    : { bg: "#FFFFFF", card: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", faint: "#8A8A8A", line: "#EFEFEF", border: "#E3E3E3" };
}
type P = ReturnType<typeof palette>;

/* ── icons (stroke, 22px) ── */
const I = {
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
  alert: <><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>,
  chev: <path d="m9 18 6-6-6-6" />,
  plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
};
function Icon({ d, size = 22, color = "currentColor", w = 1.8 }: { d: ReactNode; size?: number; color?: string; w?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>{d}</svg>;
}

type MenuRow = { id: string; label: string; icon: ReactNode; to: string; right?: string };

const STATUS_LABEL: Record<string, string> = {
  pending: "New", confirmed: "Confirmed", processing: "Processing", packaged: "Packed", ready: "Ready",
};
function statusLabel(s: string) {
  const k = String(s || "").toLowerCase();
  return STATUS_LABEL[k] || k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}
function nextStep(o: ActionOrder) {
  const s = String(o.status || "").toLowerCase();
  const pickup = String(o.deliveryMethod || "").toLowerCase() === "pickup";
  if (["created", "pending", "confirmed"].includes(s)) return "Start packing";
  if (s === "processing") return pickup ? "Mark as packed" : "Mark as ready";
  if (s === "ready") return "Book delivery";
  return "Open order";
}
function when(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function MobileSellerDashboard(props: MobileSellerDashboardProps) {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { isExternalRiderSystemEnabled, isMultiVendor, allowSellerDirectSupportMessages, suggestionsEnabled } = usePlatformSettings();
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = palette(dark);
  const m = props.metrics;

  const { data: unread = 0 } = useQuery<number>({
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

  // Same visibility rules as DashboardSidebar for role "seller".
  const features = ((user as any)?.roleFeatures || {}) as Record<string, boolean>;
  const on = (gate: string | string[]) => (Array.isArray(gate) ? gate.some((k) => features[k] !== false) : features[gate] !== false);
  const showInternalRiders = !isExternalRiderSystemEnabled;
  const pendingFul = m.pendingDeliveryOrders + m.pendingPickupOrders;

  const sell: MenuRow[] = [
    { id: "orders", label: "Orders", icon: I.package, to: "/seller/orders", right: m.pendingOrders ? `${m.pendingOrders} need action` : undefined },
    { id: "products", label: "My Products", icon: I.bag, to: "/seller/products" },
    { id: "categories", label: "Categories", icon: I.grid, to: "/seller/categories" },
    { id: "media-library", label: "Media Library", icon: I.image, to: "/seller/media-library" },
    { id: "coupons", label: "Coupons", icon: I.tag, to: "/seller/coupons" },
    { id: "promotions", label: "Promotions", icon: I.megaphone, to: "/seller/promotions" },
    { id: "deliveries", label: "Deliveries", icon: I.truck, to: "/seller/deliveries" },
    { id: "reviews", label: "Ratings & Reviews", icon: I.star, to: "/seller/reviews" },
  ].filter((r) => {
    if (r.id === "media-library") return on(["products.create", "products.edit"]);
    if (r.id === "products") return on(["products.create", "products.edit", "products.delete"]);
    if (r.id === "categories") return on("categories.manage");
    if (r.id === "orders") return on("orders.view");
    if (r.id === "coupons") return on("promotions.manage");
    if (r.id === "promotions") return features["promotions.manage"] !== false && isMultiVendor;
    if (r.id === "deliveries") return features["deliveries.view"] !== false && showInternalRiders;
    if (r.id === "reviews") return on("reviews.manage");
    return true;
  });
  const money: MenuRow[] = [
    { id: "payment-setup", label: "Payment Setup", icon: I.wallet, to: "/seller/payment-setup", right: props.needsPayoutSetup ? "Set up" : undefined },
    { id: "analytics", label: "Analytics", icon: I.chart, to: "/seller/analytics" },
  ].filter((r) => (r.id === "payment-setup" ? on("payouts.request") : on("analytics.view")));
  const shop: MenuRow[] = [
    { id: "settings", label: "Settings", icon: I.settings, to: "/seller/settings" },
    { id: "notifications", label: "Notifications", icon: I.bell, to: "/seller/notifications", right: unread ? String(unread) : undefined },
    { id: "messages", label: "Messages", icon: I.message, to: "/seller/messages" },
    { id: "support", label: "Support", icon: I.headphones, to: "/support" },
    { id: "seller-chat", label: "Seller Chat", icon: I.chat, to: "/seller-chat" },
    { id: "suggestions", label: "Suggestions", icon: I.bulb, to: "/suggestions" },
    { id: "referral", label: "Referral", icon: I.gift, to: "/referral" },
  ].filter((r) => {
    if (r.id === "messages") return features["messages.view"] !== false && allowSellerDirectSupportMessages;
    if (r.id === "support") return features["support.view"] !== false && !allowSellerDirectSupportMessages;
    if (r.id === "suggestions") return suggestionsEnabled;
    return true;
  });
  const personal: MenuRow[] = [
    { id: "my-cart", label: "Shopping Cart", icon: I.cart, to: "/cart" },
    { id: "my-purchases", label: "My Purchases", icon: I.bag, to: "/orders" },
    { id: "my-wishlist", label: "My Wishlist", icon: I.heart, to: "/wishlist" },
  ];

  const page: CSSProperties = { minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: F, paddingBottom: "calc(110px + env(safe-area-inset-bottom, 0px))" };
  const card: CSSProperties = { border: `1px solid ${p.border}`, borderRadius: 16, background: p.card };

  const roundBtn = (label: string, d: ReactNode, to: string, badge?: number) => (
    <button type="button" aria-label={badge ? `${label}, ${badge} unread` : label} onClick={() => navigate(to)}
      style={{ position: "relative", width: 42, height: 42, borderRadius: 21, border: `1px solid ${p.border}`, background: p.card, color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
      <Icon d={d} size={20} />
      {badge ? <span style={{ position: "absolute", top: -3, right: -3, minWidth: 18, height: 18, padding: "0 5px", borderRadius: 9, background: TEAL, color: "#fff", font: `700 11px ${F}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}>{badge > 99 ? "99+" : badge}</span> : null}
    </button>
  );

  const Alert = ({ title, text, action, onAction, tone = "warn", testId }: { title: string; text: string; action?: string; onAction?: () => void; tone?: "warn" | "info"; testId?: string }) => (
    <div data-testid={testId} style={{ ...card, display: "flex", gap: 12, padding: 14, alignItems: "flex-start" }}>
      <Icon d={I.alert} color={tone === "warn" ? "#C77700" : TEAL} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 13, color: p.soft, marginTop: 3, lineHeight: 1.45 }}>{text}</div>
        {action && onAction && (
          <button type="button" onClick={onAction} style={{ marginTop: 10, height: 36, padding: "0 16px", borderRadius: 18, border: tone === "info" ? `1.5px solid ${p.ink}` : "none", background: tone === "info" ? "transparent" : TEAL, color: tone === "info" ? p.ink : "#fff", font: `700 13px ${F}`, cursor: "pointer" }}>{action}</button>
        )}
      </div>
    </div>
  );

  const Stat = ({ label, value, sub, to }: { label: string; value: string; sub?: string; to?: string }) => (
    <button type="button" onClick={to ? () => navigate(to) : undefined} disabled={!to}
      style={{ ...card, width: "100%", height: "100%", boxSizing: "border-box", padding: 14, textAlign: "left", color: p.ink, fontFamily: F, cursor: to ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 12.5, color: p.soft }}>{label}</span>
      <span style={{ fontSize: 21, fontWeight: 700, letterSpacing: -0.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
      {sub && <span style={{ fontSize: 11.5, color: p.faint, lineHeight: 1.35 }}>{sub}</span>}
    </button>
  );

  const Group = ({ title, rows }: { title: string; rows: MenuRow[] }) => rows.length ? (
    <section style={{ padding: "22px 20px 0" }} aria-label={title}>
      <div style={{ fontSize: 13, fontWeight: 600, color: p.faint, padding: "0 4px 6px" }}>{title}</div>
      <div style={{ ...card, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <button key={r.id} type="button" onClick={() => navigate(r.to)} data-testid={`m-seller-nav-${r.id}`}
            style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, minHeight: 54, padding: "0 14px", border: "none", borderTop: i === 0 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, font: `500 15px ${F}`, cursor: "pointer", textAlign: "left" }}>
            <Icon d={r.icon} size={21} />
            <span style={{ flex: 1 }}>{r.label}</span>
            {r.right && <span style={{ fontSize: 13, color: r.id === "notifications" || r.id === "orders" || r.id === "payment-setup" ? TEAL : p.soft, fontWeight: 600 }}>{r.right}</span>}
            <Icon d={I.chev} size={18} color={p.faint} w={2} />
          </button>
        ))}
      </div>
    </section>
  ) : null;

  const initial = (props.shopName || "S").trim().charAt(0).toUpperCase();
  const statusText = props.storeMissing ? "Setting up your shop" : props.needsPayoutSetup ? "Live · payout not set up" : "Live";

  return (
    <div style={page} data-testid="mobile-seller-dashboard">
      {/* Header */}
      <header style={{ display: "flex", alignItems: "center", gap: 12, padding: "max(14px, env(safe-area-inset-top, 0px)) 20px 0" }}>
        {props.logo
          ? <img src={props.logo} alt="" style={{ width: 48, height: 48, borderRadius: 24, objectFit: "cover", border: `1px solid ${p.border}` }} />
          : <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 24, background: TEAL, color: "#fff", display: "grid", placeItems: "center", font: `700 20px ${F}` }}>{initial}</span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: p.soft }}>Seller dashboard</div>
          <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" } as CSSProperties}>{props.shopName || "My shop"}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: p.soft, marginTop: 1 }}>
            <span style={{ width: 7, height: 7, borderRadius: 4, background: props.storeMissing || props.needsPayoutSetup ? "#E8A317" : "#1E9E5A" }} />
            {statusText}{props.planLabel ? ` · ${props.planLabel}` : ""}
          </div>
        </div>
        {roundBtn("Notifications", I.bell, "/seller/notifications", unread)}
        {roundBtn("Settings", I.settings, "/seller/settings")}
      </header>

      {/* Alerts (same conditions as desktop) */}
      {(props.needsPayoutSetup || props.storeMissing || props.lowStock.length > 0 || props.tierNotice) && (
        <div style={{ padding: "18px 20px 0", display: "flex", flexDirection: "column", gap: 10 }}>
          {props.needsPayoutSetup && (
            <Alert testId="m-alert-payout" title="Set up your payout account" text="Add mobile money or a bank account to receive payments from your sales."
              action="Set up payment" onAction={() => navigate("/seller/payment-setup")} />
          )}
          {props.storeMissing && (
            <Alert tone="info" title="Store setup in progress" text="Your seller account is approved and your shop is being created. This usually takes a few moments."
              action={props.refreshingStore ? "Refreshing…" : "Refresh"} onAction={props.onRefreshStore} />
          )}
          {props.lowStock.length > 0 && (
            <Alert testId="m-alert-stock" title={`${props.lowStock.length} product${props.lowStock.length === 1 ? "" : "s"} running low`}
              text={props.lowStock.slice(0, 3).map((x) => `${x.name} (${x.left} left)`).join(", ") + (props.lowStock.length > 3 ? ` and ${props.lowStock.length - 3} more` : "")}
              action="Manage products" onAction={() => navigate("/seller/products")} />
          )}
          {props.tierNotice && (
            <Alert tone={props.tierNotice.tone} title={props.tierNotice.title} text={props.tierNotice.text} action={props.tierNotice.action} onAction={props.onUpgrade} />
          )}
        </div>
      )}

      {/* Quick actions */}
      <div style={{ display: "flex", gap: 10, padding: "18px 20px 0" }}>
        <button type="button" onClick={() => navigate("/seller/products?action=add")} data-testid="m-seller-add-product"
          style={{ flex: 1, height: 48, borderRadius: 24, border: "none", background: TEAL, color: "#fff", font: `700 15px ${F}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}>
          <Icon d={I.plus} size={18} w={2.4} /> Add product
        </button>
        <button type="button" onClick={() => navigate(props.storeId ? `/sellers/${props.storeId}` : "/seller/settings")}
          style={{ flex: 1, height: 48, borderRadius: 24, border: `1.5px solid ${p.ink}`, background: p.bg, color: p.ink, font: `700 15px ${F}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}>
          <Icon d={I.store} size={18} /> View my shop
        </button>
      </div>

      {/* The six desktop stat cards */}
      <section aria-label="Overview" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "18px 20px 0" }}>
        <div style={{ gridColumn: "1 / -1" }}>
          <Stat label="My earnings" to="/seller/analytics"
            value={props.formatPrice(props.netEarnings !== null ? props.netEarnings : m.totalRevenue)}
            sub={props.netEarnings !== null ? `After platform fee · Gross sales ${props.formatPrice(m.totalRevenue)}` : "Gross sales · see Analytics for the full breakdown"} />
        </div>
        <Stat label="Needs your action" value={String(m.pendingOrders)} sub="Paid orders to pack or send" to="/seller/orders" />
        <Stat label="Pending fulfilment" value={String(pendingFul)} sub={`Deliveries ${m.pendingDeliveryOrders} · Pickups ${m.pendingPickupOrders}`} to="/seller/orders" />
        <Stat label="Completed" value={String(m.completedDeliveryOrders + m.completedPickupOrders)} sub={`Deliveries ${m.completedDeliveryOrders} · Pickups ${m.completedPickupOrders}`} />
        <Stat label="Total orders" value={String(m.sellerOrdersCount)}
          sub={[`Active ${pendingFul}`, m.cancelledFulfillmentOrders ? `Cancelled ${m.cancelledFulfillmentOrders}` : "", m.awaitingPaymentOrders ? `Unpaid ${m.awaitingPaymentOrders}` : ""].filter(Boolean).join(" · ")} to="/seller/orders" />
        <div style={{ gridColumn: "1 / -1" }}>
          <Stat label="Remaining stock" value={`${m.remainingStockUnits} item${m.remainingStockUnits === 1 ? "" : "s"}`} sub="Across all your active products" to="/seller/products" />
        </div>
      </section>

      {/* Orders that need action */}
      <section aria-label="Needs your action" style={{ padding: "24px 20px 0" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "0 4px 8px" }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>Needs your action</span>
          <button type="button" onClick={() => navigate("/seller/orders")} style={{ border: "none", background: "transparent", color: TEAL, font: `600 14px ${F}`, cursor: "pointer" }}>All orders</button>
        </div>
        {props.ordersLoading && props.actionOrders.length === 0 ? (
          <div style={{ ...card, padding: 18, fontSize: 14, color: p.soft }}>Checking your latest paid orders…</div>
        ) : props.actionOrders.length === 0 ? (
          <div style={{ ...card, padding: 18, textAlign: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>You're all caught up</div>
            <div style={{ fontSize: 13, color: p.soft, marginTop: 4 }}>No paid orders need packing or sending right now.</div>
          </div>
        ) : (
          <div style={{ ...card, overflow: "hidden" }}>
            {props.actionOrders.map((o, i) => (
              <button key={o.id} type="button" data-testid={`m-seller-order-${o.id}`}
                onClick={() => navigate(`/seller/orders/${encodeURIComponent(o.id)}?context=seller${o.orderNumber ? `&orderNumber=${encodeURIComponent(o.orderNumber)}` : ""}`)}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: "none", borderTop: i === 0 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, fontFamily: F, cursor: "pointer", textAlign: "left" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>#{o.orderNumber || o.id.slice(0, 8)}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: p.soft, marginTop: 2 }}>
                    {statusLabel(o.status)} · {String(o.deliveryMethod || "").toLowerCase() === "pickup" ? "Pickup" : "Delivery"}{when(o.createdAt) ? ` · ${when(o.createdAt)}` : ""}
                  </span>
                  <span style={{ display: "block", fontSize: 12.5, color: TEAL, fontWeight: 600, marginTop: 3 }}>{nextStep(o)}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{props.formatPrice(o.total)}</span>
                <Icon d={I.chev} size={18} color={p.faint} w={2} />
              </button>
            ))}
          </div>
        )}
      </section>

      <Group title="Sell" rows={sell} />
      <Group title="Money" rows={money} />
      <Group title="Shop and support" rows={shop} />
      <Group title="My shopping" rows={personal} />
    </div>
  );
}

export default MobileSellerDashboard;
