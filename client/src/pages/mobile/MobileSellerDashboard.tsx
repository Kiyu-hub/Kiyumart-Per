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
import { useState, type CSSProperties } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation } from "wouter";
import { MobileSellerDrawer, SELLER_ICONS, SellerIcon, useSellerUnreadCount, type IconSource } from "@/components/mobile/MobileSellerDrawer";
import { AlertCircle, Bell, Plus, Store, ChevronRight, DollarSign, ShoppingBag, Truck, Package, TrendingUp } from "lucide-react";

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

/* ── icons: the same lucide set as the desktop dashboard ── */
const I = { alert: AlertCircle, bell: Bell, plus: Plus, store: Store, chev: ChevronRight };
function Icon({ d, size = 22, color = "currentColor", w = 1.8 }: { d: IconSource; size?: number; color?: string; w?: number }) {
  return <SellerIcon d={d} size={size} color={color} w={w} />;
}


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
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = palette(dark);
  const m = props.metrics;

  const unread = useSellerUnreadCount();
  const [menuOpen, setMenuOpen] = useState(false);
  const pendingFul = m.pendingDeliveryOrders + m.pendingPickupOrders;

  const page: CSSProperties = { minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: F, paddingBottom: "calc(110px + env(safe-area-inset-bottom, 0px))" };
  const card: CSSProperties = { border: `1px solid ${p.border}`, borderRadius: 16, background: p.card };

  const roundBtn = (label: string, d: IconSource, to: string, badge?: number) => (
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

  // Six equal cards, each with its own colour on the left edge.
  // Same cards as desktop (MetricCard): title, the desktop icon in teal, value, details.
  // One neutral border, no extra colours.
  const Stat = ({ label, value, sub, to, icon }: { label: string; value: string; sub?: string; to?: string; icon: IconSource }) => (
    <button type="button" onClick={to ? () => navigate(to) : undefined} disabled={!to}
      style={{ ...card, width: "100%", height: 124, boxSizing: "border-box", padding: "12px 12px 12px 14px", textAlign: "left", color: p.ink, fontFamily: F, cursor: to ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 3, minWidth: 0, overflow: "hidden" }}>
      <span style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 6 }}>
        <span style={{ fontSize: 12.5, color: p.soft, fontWeight: 600 }}>{label}</span>
        <Icon d={icon} size={18} color={TEAL} />
      </span>
      <span style={{ fontSize: value.length > 10 ? 18 : 22, fontWeight: 700, letterSpacing: -0.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
      {sub && <span style={{ fontSize: 11.5, color: p.faint, lineHeight: 1.35, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" } as CSSProperties}>{sub}</span>}
    </button>
  );

  const initial = (props.shopName || "S").trim().charAt(0).toUpperCase();
  const statusText = props.storeMissing ? "Setting up your shop" : props.needsPayoutSetup ? "Live · payout not set up" : "Live";

  return (
    <div style={page} data-testid="mobile-seller-dashboard">
      {/* Header */}
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "max(14px, env(safe-area-inset-top, 0px)) 16px 0" }}>
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} data-testid="m-seller-menu"
          style={{ width: 42, height: 42, borderRadius: 21, border: `1px solid ${p.border}`, background: p.card, color: p.ink, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
          <Icon d={SELLER_ICONS.menu} size={20} w={2} />
        </button>
        {props.logo
          ? <img src={props.logo} alt="" style={{ width: 42, height: 42, borderRadius: 21, objectFit: "cover", border: `1px solid ${p.border}`, flexShrink: 0 }} />
          : <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: 21, background: TEAL, color: "#fff", display: "grid", placeItems: "center", font: `700 18px ${F}`, flexShrink: 0 }}>{initial}</span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: p.soft }}>Seller dashboard</div>
          <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.2, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" } as CSSProperties}>{props.shopName || "My shop"}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: p.soft, marginTop: 1 }}>
            <span style={{ width: 7, height: 7, borderRadius: 4, background: props.storeMissing || props.needsPayoutSetup ? "#E8A317" : "#1E9E5A" }} />
            {statusText}{props.planLabel ? ` · ${props.planLabel}` : ""}
          </div>
        </div>
        {roundBtn("Notifications", I.bell, "/seller/notifications", unread)}
      </header>

      {/* Alerts (same conditions as desktop) */}
      {(props.needsPayoutSetup || props.storeMissing || props.lowStock.length > 0 || props.tierNotice) && (
        <div style={{ padding: "18px 16px 0", display: "flex", flexDirection: "column", gap: 10 }}>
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
      <div style={{ display: "flex", gap: 10, padding: "18px 16px 0" }}>
        <button type="button" onClick={() => navigate("/seller/products?action=add")} data-testid="m-seller-add-product"
          style={{ flex: 1, height: 48, borderRadius: 24, border: "none", background: TEAL, color: "#fff", font: `700 15px ${F}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}>
          <Icon d={I.plus} size={18} w={2.4} /> Add product
        </button>
        <button type="button" onClick={() => navigate(props.storeId ? `/sellers/${props.storeId}` : "/seller/settings")}
          style={{ flex: 1, height: 48, borderRadius: 24, border: `1.5px solid ${p.ink}`, background: p.bg, color: p.ink, font: `700 15px ${F}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}>
          <Icon d={I.store} size={18} /> View my shop
        </button>
      </div>

      {/* The six desktop stat cards — equal size */}
      <section aria-label="Overview" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "18px 16px 0" }}>
        <Stat icon={DollarSign} label="My earnings" to="/seller/analytics"
          value={props.formatPrice(props.netEarnings !== null ? props.netEarnings : m.totalRevenue)}
          sub={props.netEarnings !== null ? `After platform fee · Gross ${props.formatPrice(m.totalRevenue)}` : "Gross sales"} />
        <Stat icon={ShoppingBag} label="Needs your action" value={String(m.pendingOrders)} sub="Paid orders to pack or send" to="/seller/orders" />
        <Stat icon={Truck} label="Pending fulfilment" value={String(pendingFul)} sub={`Deliveries ${m.pendingDeliveryOrders} · Pickups ${m.pendingPickupOrders}`} to="/seller/orders" />
        <Stat icon={Package} label="Completed" value={String(m.completedDeliveryOrders + m.completedPickupOrders)} sub={`Deliveries ${m.completedDeliveryOrders} · Pickups ${m.completedPickupOrders}`} />
        <Stat icon={Package} label="Total orders" value={String(m.sellerOrdersCount)}
          sub={[`Active ${pendingFul}`, m.cancelledFulfillmentOrders ? `Cancelled ${m.cancelledFulfillmentOrders}` : "", m.awaitingPaymentOrders ? `Unpaid ${m.awaitingPaymentOrders}` : ""].filter(Boolean).join(" · ")} to="/seller/orders" />
        <Stat icon={TrendingUp} label="Remaining stock" value={`${m.remainingStockUnits} item${m.remainingStockUnits === 1 ? "" : "s"}`} sub="Across your active products" to="/seller/products" />
      </section>

      {/* Orders that need action */}
      <section aria-label="Needs your action" style={{ padding: "24px 16px 0" }}>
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
                  <span style={{ display: "block", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#{displayOrderNumber(o)}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: p.soft, marginTop: 2 }}>
                    {statusLabel(o.status)} · {String(o.deliveryMethod || "").toLowerCase() === "pickup" ? "Pickup" : "Delivery"}{when(o.createdAt) ? ` · ${when(o.createdAt)}` : ""}
                  </span>
                  <span style={{ display: "block", fontSize: 12.5, color: TEAL, fontWeight: 600, marginTop: 3 }}>{nextStep(o)}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, flexShrink: 0 }}>{props.formatPrice(o.total)}</span>
                <Icon d={I.chev} size={18} color={p.faint} w={2} />
              </button>
            ))}
          </div>
        )}
      </section>

      <MobileSellerDrawer open={menuOpen} onClose={() => setMenuOpen(false)} pendingOrders={m.pendingOrders} needsPayoutSetup={props.needsPayoutSetup} />
    </div>
  );
}

export default MobileSellerDashboard;
