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
  /** Seller orders (light) for the range buttons and the sales trend. */
  orders?: DashOrder[];
  productCount?: number | null;
  productLimit?: number | null;
}

export interface DashOrder {
  status: string;
  paymentStatus?: string | null;
  deliveryMethod?: string | null;
  subtotal?: number | string | null;
  total?: number | string | null;
  couponDiscount?: number | string | null;
  createdAt?: string | null;
  deliveredAt?: string | null;
}

type Range = "today" | "7d" | "30d" | "all";
const num = (v: unknown) => Number(v || 0) || 0;
const low = (v: unknown) => String(v || "").toLowerCase().trim();
const isPaid = (o: DashOrder) => ["paid", "completed", "success"].includes(low(o.paymentStatus));
const isDone = (o: DashOrder) => ["completed", "delivered"].includes(low(o.status));
const revenueOf = (o: DashOrder) => Math.max(0, num(o.subtotal ?? o.total) - num(o.couponDiscount));
function rangeStart(r: Range) {
  if (r === "all") return 0;
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (r === "7d") d.setDate(d.getDate() - 6);
  if (r === "30d") d.setDate(d.getDate() - 29);
  return d.getTime();
}
/** Bars for the sales trend: daily for today / 7 days, 3-day steps for 30 days, monthly for all time. */
function trendBars(orders: DashOrder[], r: Range) {
  const done = orders.filter((o) => isPaid(o) && isDone(o));
  const at = (o: DashOrder) => new Date(o.deliveredAt || o.createdAt || 0).getTime();
  const out: { label: string; value: number }[] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (r === "all") {
    for (let i = 5; i >= 0; i--) {
      const s = new Date(today.getFullYear(), today.getMonth() - i, 1).getTime();
      const e = new Date(today.getFullYear(), today.getMonth() - i + 1, 1).getTime();
      out.push({ label: new Date(s).toLocaleDateString("en-GB", { month: "short" }), value: done.filter((o) => at(o) >= s && at(o) < e).reduce((a, o) => a + revenueOf(o), 0) });
    }
    return out;
  }
  const step = r === "30d" ? 3 : 1;
  const count = r === "30d" ? 10 : 7;
  for (let i = count - 1; i >= 0; i--) {
    const e = today.getTime() + 86400000 - i * step * 86400000;
    const s = e - step * 86400000;
    const d = new Date(e - 1);
    out.push({ label: step === 1 ? d.toLocaleDateString("en-GB", { weekday: "short" }) : `${d.getDate()}/${d.getMonth() + 1}`, value: done.filter((o) => at(o) >= s && at(o) < e).reduce((a, o) => a + revenueOf(o), 0) });
  }
  return out;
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

  const [range, setRange] = useState<Range>("30d");
  const orders = props.orders || [];
  const start = rangeStart(range);
  const inRange = orders.filter((o) => new Date(o.deliveredAt || o.createdAt || 0).getTime() >= start);
  const rangeLabel = range === "today" ? "today" : range === "7d" ? "last 7 days" : range === "30d" ? "last 30 days" : "all time";
  const earnings = range === "all"
    ? (props.netEarnings !== null ? props.netEarnings : m.totalRevenue)
    : inRange.filter((o) => isPaid(o) && isDone(o)).reduce((a, o) => a + revenueOf(o), 0);
  const doneInRange = inRange.filter((o) => isPaid(o) && isDone(o));
  const doneDel = range === "all" ? m.completedDeliveryOrders : doneInRange.filter((o) => low(o.deliveryMethod) !== "pickup").length;
  const donePick = range === "all" ? m.completedPickupOrders : doneInRange.filter((o) => low(o.deliveryMethod) === "pickup").length;
  const bars = trendBars(orders, range);
  const maxBar = Math.max(1, ...bars.map((b) => b.value));
  const hasSales = bars.some((b) => b.value > 0);
  const productsValue = props.productLimit ? `${props.productCount ?? 0} of ${props.productLimit}` : String(props.productCount ?? 0);
  const productsSub = props.productLimit
    ? `${props.planLabel || "Your plan"} · ${Math.max(0, props.productLimit - (props.productCount ?? 0))} slots left`
    : props.planLabel || "Listed in your shop";
  const iconBtn: CSSProperties = { position: "relative", width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" };
  const sectionLabel = (t: string) => <div style={{ padding: "24px 24px 6px", fontSize: 13, fontWeight: 600, color: p.faint }}>{t}</div>;

  return (
    <div style={page} data-testid="mobile-seller-dashboard">
      {/* Header (approved Dashboard A, 6 Dec 2026): menu · Dashboard · + · bell */}
      <header style={{ position: "sticky", top: 0, zIndex: 20, background: p.bg, display: "grid", gridTemplateColumns: "88px 1fr 88px", alignItems: "center", height: 56, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 0", boxSizing: "content-box" }}>
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} data-testid="m-seller-menu" style={iconBtn}>
          <Icon d={SELLER_ICONS.menu} size={22} w={2} />
        </button>
        <h1 style={{ margin: 0, textAlign: "center", fontSize: 17, fontWeight: 700 }}>Dashboard</h1>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" aria-label="Add product" onClick={() => navigate("/seller/products?action=add")} data-testid="m-seller-add-product" style={iconBtn}>
            <Icon d={I.plus} size={24} w={2} />
          </button>
          <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} onClick={() => navigate("/seller/notifications")} style={iconBtn}>
            <Icon d={I.bell} size={22} />
            {unread ? <span style={{ position: "absolute", top: 4, right: 4, minWidth: 18, height: 18, padding: "0 5px", borderRadius: 9, background: TEAL, color: "#fff", font: `700 11px ${F}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}>{unread > 99 ? "99+" : unread}</span> : null}
          </button>
        </div>
      </header>

      {/* Alerts (same conditions as desktop) */}
      {/* Plan info lives on the Products card; only plan warnings (near or at the limit) show here. */}
      {(props.needsPayoutSetup || props.storeMissing || props.tierNotice?.tone === "warn") && (
        <div style={{ padding: "8px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
          {props.needsPayoutSetup && (
            <Alert testId="m-alert-payout" title="Set up your payout account" text="Add your Mobile Money number to receive your share of every sale."
              action="Set up payment" onAction={() => navigate("/seller/payment-setup")} />
          )}
          {props.storeMissing && (
            <Alert tone="info" title="Store setup in progress" text="Your seller account is approved and your shop is being created. This usually takes a few moments."
              action={props.refreshingStore ? "Refreshing…" : "Refresh"} onAction={props.onRefreshStore} />
          )}
          {props.tierNotice?.tone === "warn" && (
            <Alert tone={props.tierNotice.tone} title={props.tierNotice.title} text={props.tierNotice.text} action={props.tierNotice.action} onAction={props.onUpgrade} />
          )}
        </div>
      )}

      {/* Range */}
      <div role="tablist" style={{ display: "flex", gap: 8, padding: "10px 24px 2px", overflowX: "auto", scrollbarWidth: "none" } as CSSProperties}>
        {([["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["all", "All time"]] as [Range, string][]).map(([v, l]) => {
          const on = v === range;
          return (
            <button key={v} type="button" role="tab" aria-selected={on} onClick={() => setRange(v)} data-testid={`m-dash-range-${v}`}
              style={{ flexShrink: 0, height: 36, padding: "0 14px", borderRadius: 18, font: `${on ? 700 : 500} 14px ${F}`, cursor: "pointer", background: on ? p.ink : p.bg, color: on ? p.bg : p.ink, border: `1px solid ${on ? p.ink : "#D6D6D6"}` }}>{l}</button>
          );
        })}
      </div>

      {/* The desktop cards (+ Products) */}
      <section aria-label="Overview" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
        <Stat icon={DollarSign} label="My earnings" to="/seller/analytics" value={props.formatPrice(earnings)}
          sub={range === "all" && props.netEarnings !== null ? `After platform fee · Gross ${props.formatPrice(m.totalRevenue)}` : `Gross sales, ${rangeLabel}`} />
        <Stat icon={ShoppingBag} label="Needs your action" value={String(m.pendingOrders)} sub="Paid orders to pack or send" to="/seller/orders" />
        <Stat icon={Truck} label="Pending fulfilment" value={String(pendingFul)} sub={`Deliveries ${m.pendingDeliveryOrders} · Pickups ${m.pendingPickupOrders}`} to="/seller/orders" />
        <Stat icon={Package} label="Completed" value={String(doneDel + donePick)} sub={`Deliveries ${doneDel} · Pickups ${donePick}`} />
        <Stat icon={Store} label="Products" value={productsValue} sub={productsSub} to="/seller/products" />
        <Stat icon={TrendingUp} label="Remaining stock" value={`${m.remainingStockUnits} item${m.remainingStockUnits === 1 ? "" : "s"}`} sub="Across your active products" to="/seller/products" />
      </section>

      {/* Sales trend */}
      {sectionLabel("Sales trend")}
      <div style={{ margin: "0 24px", padding: "16px 14px 12px", ...card }}>
        {!hasSales ? (
          <div style={{ fontSize: 14, color: p.soft, textAlign: "center", padding: "26px 0" }}>No completed sales in this range yet.</div>
        ) : (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 124 }}>
            {bars.map((b, i) => (
              <div key={i} title={`${b.label}: ${props.formatPrice(b.value)}`} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <div style={{ width: "100%", maxWidth: 26, height: Math.max(4, Math.round((b.value / maxBar) * 96)), borderRadius: "6px 6px 2px 2px", background: i === bars.length - 1 ? TEAL : (dark ? "#1F3F3B" : "#CFE5E2") }} />
                <span style={{ fontSize: 10.5, color: p.faint, whiteSpace: "nowrap" }}>{b.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Orders that need action */}
      {sectionLabel("Needs your action")}
      <section aria-label="Needs your action" style={{ padding: "0 24px" }}>
        {props.ordersLoading && props.actionOrders.length === 0 ? (
          <div style={{ fontSize: 14, color: p.soft, padding: "8px 0" }}>Checking your latest paid orders…</div>
        ) : props.actionOrders.length === 0 ? (
          <div style={{ fontSize: 14, color: p.soft, padding: "8px 0" }}>You're all caught up. No paid orders need packing or sending right now.</div>
        ) : props.actionOrders.map((o, i) => (
          <button key={o.id} type="button" data-testid={`m-seller-order-${o.id}`}
            onClick={() => navigate(`/seller/orders/${encodeURIComponent(o.id)}`)}
            style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", border: "none", borderBottom: i === props.actionOrders.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, fontFamily: F, cursor: "pointer", textAlign: "left" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#{displayOrderNumber(o)}</span>
              <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>
                {low(o.deliveryMethod) === "pickup" ? "Pick up at the shop" : "Delivery"}{when(o.createdAt) ? ` · ${when(o.createdAt)}` : ""}
              </span>
              <span style={{ display: "block", fontSize: 13, color: "#B25E00", fontWeight: 700, marginTop: 3 }}>{nextStep(o)}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, flexShrink: 0 }}>{props.formatPrice(o.total)}</span>
          </button>
        ))}
      </section>

      {/* Low stock */}
      {props.lowStock.length > 0 && (
        <>
          {sectionLabel("Low stock")}
          <div style={{ padding: "0 24px" }}>
            {props.lowStock.slice(0, 5).map((x, i, arr) => (
              <button key={x.name + i} type="button" onClick={() => navigate("/seller/products")}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 12, padding: "11px 0", border: "none", borderBottom: i === arr.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, font: `400 15px ${F}`, textAlign: "left", cursor: "pointer" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
                <span style={{ color: x.left <= 0 ? "#B3261E" : "#B25E00", fontWeight: 700, flexShrink: 0 }}>{x.left <= 0 ? "Out of stock" : `${x.left} left`}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <MobileSellerDrawer open={menuOpen} onClose={() => setMenuOpen(false)} pendingOrders={m.pendingOrders} needsPayoutSetup={props.needsPayoutSetup} />
    </div>
  );
}

export default MobileSellerDashboard;
