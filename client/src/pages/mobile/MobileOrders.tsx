import { orderPaymentNotice, stepLabel } from "@shared/orderSteps";
import { groupOrdersByCheckoutSession, type CheckoutOrderGroup } from "@shared/orderCheckoutGrouping";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation } from "wouter";
import { ChevronRight, ShoppingBag } from "lucide-react";
import { useHaptic } from "@/hooks/useHaptic";
import { SubpageShell, SubpageTabs, subpageColors, useSubpageDark, SUB_TEAL } from "@/components/mobile/MobileSubpage";

/*
 * Phone "My orders" (approved 28 Nov 2026). Plain list, All / Active / Completed /
 * Cancelled / Receipts. Delivered orders count as Completed. Orders from one
 * checkout are grouped so each multi-shop purchase appears once.
 */

interface OrderItem {
  productId: string; productName: string; quantity: number; price: string;
  image?: string | null; selectedColor?: string | null; selectedSize?: string | null;
}
interface Order {
  id: string; orderNumber?: string; status: string; paymentStatus: string;
  totalAmount: string; createdAt: string; items: OrderItem[];
  subtotal?: string | number; deliveryFee?: string | number; processingFee?: string | number;
  paymentReference?: string | null; deliveryMethod?: string;
  checkoutSessionId?: string | null;
  externalDeliveryType?: string | null;
  seller?: { storeName?: string | null } | null;
}
type OrderGroup = CheckoutOrderGroup<Order>;
type FilterTab = "all" | "active" | "completed" | "cancelled" | "receipts";

interface MobileOrdersProps {
  orders: Order[];
  isLoading: boolean;
  onDeleteOrder: (id: string) => void;
}

const DONE = ["delivered", "completed"];
const isCompleted = (s: string) => DONE.includes(String(s || "").toLowerCase());
const isCancelled = (s: string) => String(s || "").toLowerCase() === "cancelled";
const isTerminal = (o: Order) => isCompleted(o.status) || isCancelled(o.status);
const isPaidOrder = (order: Order) => ["paid", "completed", "success", "successful"].includes(String(order.paymentStatus || "").toLowerCase());
const isCancelledGroup = (group: OrderGroup) => group.orders.every((o) => isCancelled(o.status));
const isCompletedGroup = (group: OrderGroup) =>
  group.orders.every(isTerminal) && group.orders.some((o) => isCompleted(o.status));
const isActiveGroup = (group: OrderGroup) => !group.orders.every(isTerminal);

function paymentLabel(order: Order): string | null {
  return orderPaymentNotice(order)?.label || null;
}

function groupStatusLabel(group: OrderGroup, internalRiders: boolean): string {
  if (isCancelledGroup(group)) return "Cancelled";
  if (isCompletedGroup(group)) return "Completed";

  const paymentLabels = group.orders.map(paymentLabel).filter((label): label is string => !!label);
  if (paymentLabels.includes("Payment failed")) return "Payment failed";
  if (paymentLabels.includes("Payment required")) return "Payment required";
  if (paymentLabels.includes("Payment processing")) return "Payment processing";

  const labels = new Set(group.orders.map((o) => orderStatusLabel(o, internalRiders)));
  return labels.size === 1 ? Array.from(labels)[0] : "In progress";
}

function statusBadgeStyle(label: string, isDark: boolean): CSSProperties {
  if (label === "Completed") {
    return { color: isDark ? "#81C995" : "#1E7E34" };
  }
  if (label === "Cancelled") {
    return { color: isDark ? "#F28B82" : "#B3261E" };
  }
  if (label === "Payment failed") {
    return { color: isDark ? "#F28B82" : "#B3261E" };
  }
  if (label.startsWith("Payment") || label === "Waiting for payment") {
    return { color: isDark ? "#FDD663" : "#8A5700" };
  }
  return { color: isDark ? "#FDD663" : "#8A5700" };
}

/** The current step name — the same word the seller and the Track order page use. */
export function orderStatusLabel(order: { status: string; paymentStatus?: string | null; deliveryMethod?: string | null; deliveryZoneId?: string | null; externalDeliveryType?: string | null; externalDeliveryByBus?: boolean | null }, internalRiders: boolean): string {
  return stepLabel(order, internalRiders);
}

const money = (n: number) => "GH₵" + (Number.isFinite(n) ? n : 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const shortDate = (v: string) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GH", { day: "numeric", month: "short" });
};

export function MobileOrders({ orders, isLoading, onDeleteOrder }: MobileOrdersProps) {
  const isDark = useSubpageDark();
  const c = subpageColors(isDark);
  const [, navigate] = useLocation();
  const { trigger: haptic } = useHaptic();
  const [tab, setTab] = useState<FilterTab>(() => new URLSearchParams(window.location.search).get("tab") === "receipts" ? "receipts" : "all");
  const { isExternalRiderSystemEnabled } = usePlatformSettings();

  const groups = useMemo(() => groupOrdersByCheckoutSession(orders || []), [orders]);
  const paidOrders = (orders || [])
    .filter(isPaidOrder)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const internalRiders = !isExternalRiderSystemEnabled;
  const list = tab === "receipts"
    ? groupOrdersByCheckoutSession(paidOrders)
    : groups.filter((group) =>
        tab === "all" ? true : tab === "active" ? isActiveGroup(group) : tab === "completed" ? isCompletedGroup(group) : isCancelledGroup(group),
      );

  return (
    <SubpageShell title="My orders" isDark={isDark} testId="mobile-orders">
      <SubpageTabs
        isDark={isDark}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "all", label: "All" },
          { key: "active", label: "Active" },
          { key: "completed", label: "Completed" },
          { key: "cancelled", label: "Cancelled" },
          { key: "receipts", label: `Receipts (${paidOrders.length})` },
        ]}
      />

      {isLoading ? (
        <div style={{ padding: "0 24px" }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ display: "flex", gap: 14, padding: "14px 0", borderBottom: `1px solid ${c.line}` }}>
              <div style={{ width: 56, height: 70, borderRadius: 10, background: c.line }} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, paddingTop: 6 }}>
                <div style={{ height: 12, width: "60%", borderRadius: 4, background: c.line }} />
                <div style={{ height: 10, width: "40%", borderRadius: 4, background: c.line }} />
              </div>
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <div style={{ textAlign: "center", padding: "64px 32px" }}>
          <ShoppingBag size={40} strokeWidth={1.5} color={c.faint} aria-hidden="true" />
          <div style={{ marginTop: 12, fontSize: 17, fontWeight: 700 }}>{tab === "all" ? "No orders yet" : tab === "receipts" ? "No paid receipts yet" : "Nothing here"}</div>
          <div style={{ marginTop: 6, fontSize: 14, color: c.soft }}>{tab === "receipts" ? "Receipts for successful payments will appear here." : "Your orders will appear here once you shop."}</div>
          {tab === "all" && (
            <button onClick={() => navigate("/")} style={{ marginTop: 20, height: 48, padding: "0 28px", border: 0, borderRadius: 24, background: SUB_TEAL, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}>Start shopping</button>
          )}
        </div>
      ) : (
        <div style={{ padding: "0 24px" }}>
          {list.map((group, i) => {
            const first = group.orders[0];
            const firstItem = first.items?.[0];
            const total = group.orders.reduce((sum, order) => sum + (Number.parseFloat(order.totalAmount) || 0), 0);
            const totalItems = group.orders.reduce((sum, order) => sum + (order.items || []).reduce((n, item) => n + (Number(item.quantity) || 0), 0), 0);
            const shops = Array.from(new Set(group.orders.map((order) => order.seller?.storeName).filter((name): name is string => !!name)));
            const shopCount = shops.length || group.orders.length;
            const label = groupStatusLabel(group, internalRiders);
            const badge = statusBadgeStyle(label, isDark);
            const multiShop = group.orders.length > 1;
            const detail = multiShop
              ? [shortDate(first.createdAt), `${shopCount} ${shopCount === 1 ? "shop" : "shops"}`, `${totalItems} ${totalItems === 1 ? "item" : "items"}`].filter(Boolean).join(" · ")
              : [shortDate(first.createdAt), shops[0] || (firstItem ? firstItem.productName : "")].filter(Boolean).join(" · ");
            const itemImage = firstItem?.image;
            const image = itemImage ? (
              <img src={itemImage} alt="" style={{ width: 56, height: 70, borderRadius: 10, objectFit: "cover", flexShrink: 0, background: c.line }} />
            ) : (
              <span style={{ width: 56, height: 70, borderRadius: 10, background: c.line, flexShrink: 0, display: "grid", placeItems: "center" }}><ShoppingBag size={22} color={c.faint} aria-hidden="true" /></span>
            );
            const summary = (
              <>
                {image}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {multiShop ? `One checkout · ${shopCount} ${shopCount === 1 ? "shop" : "shops"}` : `#${displayOrderNumber(first)}`}
                  </span>
                  <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{detail}</span>
                  <span
                    data-testid="order-status"
                    style={{ display: "inline-flex", maxWidth: "100%", marginTop: 7, padding: "4px 9px", borderRadius: 999, fontSize: 12, lineHeight: 1.25, fontWeight: 700, ...badge }}
                  >
                    {label}
                  </span>
                  {isCompletedGroup(group) && <span style={{ marginLeft: 6, color: SUB_TEAL, fontSize: 12, fontWeight: 600 }}>Rate items</span>}
                  {group.orders.map(paymentLabel).some((payment) => ["Payment required", "Payment failed", "Payment processing"].includes(payment || "")) && (
                    <span style={{ display: "block", marginTop: 5, fontSize: 12, lineHeight: 1.4, color: c.soft }}>
                      {label === "Payment failed"
                        ? "Retry payment to continue."
                        : label === "Payment processing"
                          ? "We're confirming payment before preparation starts."
                          : "Complete payment before the shops start preparing."}
                    </span>
                  )}
                </span>
                <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{money(total)}</span>
                  {!multiShop && <ChevronRight size={18} strokeWidth={2} color={c.chev} aria-hidden="true" />}
                </span>
              </>
            );
            if (!multiShop) {
              return (
                <div key={group.key} style={{ borderBottom: i === list.length - 1 ? "none" : `1px solid ${c.line}`, paddingBottom: isPaidOrder(first) ? 8 : 0 }}>
                  <button
                    onClick={() => {
                      haptic("light");
                      navigate(paymentLabel(first) === "Payment required" || paymentLabel(first) === "Payment failed"
                        ? `/payment/${encodeURIComponent(first.id)}`
                        : `/orders/${encodeURIComponent(first.id)}`);
                    }}
                    style={{ width: "100%", display: "flex", gap: 14, alignItems: "center", padding: "14px 0", border: 0, background: c.bg, textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: "inherit" }}
                  >
                    {summary}
                  </button>
                  {isPaidOrder(first) && (
                    <button
                      type="button"
                      onClick={() => navigate(`/orders/${encodeURIComponent(first.id)}/receipt`)}
                      data-testid={`button-mobile-order-receipt-${first.id}`}
                      style={{ marginLeft: 70, padding: "4px 0 8px", border: 0, background: "transparent", color: SUB_TEAL, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                    >
                      Receipt
                    </button>
                  )}
                </div>
              );
            }
            return (
              <section key={group.key} aria-label={`Checkout with ${shopCount} shops`} style={{ padding: "14px 0", borderBottom: i === list.length - 1 ? "none" : `1px solid ${c.line}` }}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", color: c.ink, fontFamily: "inherit" }}>{summary}</div>
                <div style={{ margin: "12px 0 0 70px", borderTop: `1px solid ${c.line}` }}>
                  {group.orders.map((order, orderIndex) => {
                    const orderLabel = orderStatusLabel(order, internalRiders);
                    const orderBadge = statusBadgeStyle(orderLabel, isDark);
                    const orderPayment = paymentLabel(order);
                    const orderTitle = order.seller?.storeName || `Shop order ${orderIndex + 1}`;
                    return (
                      <div
                        key={order.id}
                        style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "10px 0", borderBottom: orderIndex === group.orders.length - 1 ? "none" : `1px solid ${c.line}` }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            haptic("light");
                            navigate(orderPayment === "Payment required" || orderPayment === "Payment failed"
                              ? `/payment/${encodeURIComponent(order.id)}`
                              : `/orders/${encodeURIComponent(order.id)}`);
                          }}
                          style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, padding: 0, textAlign: "left", border: 0, background: "transparent", color: c.ink, fontFamily: "inherit", cursor: "pointer" }}
                        >
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {orderTitle} · #{displayOrderNumber(order)}
                            </span>
                            <span style={{ display: "inline-flex", marginTop: 4, padding: "3px 8px", borderRadius: 999, fontSize: 11, lineHeight: 1.25, fontWeight: 700, ...orderBadge }}>{orderLabel}</span>
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{money(Number.parseFloat(order.totalAmount) || 0)}</span>
                          <ChevronRight size={16} color={c.chev} aria-hidden="true" />
                        </button>
                        {isPaidOrder(order) && (
                          <button
                            type="button"
                            onClick={() => navigate(`/orders/${encodeURIComponent(order.id)}/receipt`)}
                            data-testid={`button-mobile-order-receipt-${order.id}`}
                            style={{ flexShrink: 0, padding: "6px 8px", border: `1px solid ${c.line}`, borderRadius: 8, background: c.bg, color: SUB_TEAL, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                          >
                            Receipt
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </SubpageShell>
  );
}
