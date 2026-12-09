/**
 * Phone admin Orders list (approved design, 6 Dec 2026): today / need admin /
 * revenue, search, filters by who has to act, one row per order.
 */
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { MobileSellerShell, Pills, StatusBadge, Spinner, EmptyState, MI, Ico, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { displayOrderNumber } from "@/lib/orderNumber";
import { staffOrderStatus, isPickupOrder, isVipBusOrder } from "@/lib/orderStatusText";
import { isPaymentSettled, sellerStep } from "@shared/orderSteps";
import { DataExportButtons } from "@/components/DataExportButtons";

type Filter = "all" | "shop" | "in_progress" | "admin" | "completed" | "cancelled";
const ghs = (n?: number) => `GH₵${(Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function MobileAdminOrders({ orders, isLoading, internalRiders, revenue, followUpOrderIds = [], followUpLoadError = false }: {
  orders: any[];
  isLoading: boolean;
  internalRiders: boolean;
  revenue?: number;
  followUpOrderIds?: string[];
  followUpLoadError?: boolean;
}) {
  const [, navigate] = useLocation();
  const p = sellerPalette();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const rows = useMemo(() => (Array.isArray(orders) ? orders : []).map((o) => ({ o, s: staffOrderStatus(o, internalRiders) }))
    .sort((a, b) => new Date(b.o.createdAt).getTime() - new Date(a.o.createdAt).getTime()), [orders, internalRiders]);
  const followUpIds = useMemo(() => new Set(followUpOrderIds), [followUpOrderIds]);
  const isDone = (st: string) => String(st).toLowerCase() === "completed";
  const isCancelled = (st: string) => String(st).toLowerCase() === "cancelled";
  const isShopAction = (o: any) => isPaymentSettled(o) && sellerStep(o, internalRiders).action;
  const isAdminAction = (o: any, who: string) =>
    !isShopAction(o) && (who === "admin" || followUpIds.has(o.id));
  const isInProgress = (o: any, who: string) =>
    isPaymentSettled(o) &&
    !["completed", "cancelled", "refunded", "disputed"].includes(String(o.status || "").toLowerCase()) &&
    !isShopAction(o) &&
    !isAdminAction(o, who);
  const counts = {
    all: rows.length,
    shop: rows.filter((r) => isShopAction(r.o)).length,
    in_progress: rows.filter((r) => isInProgress(r.o, r.s.who)).length,
    admin: rows.filter((r) => isAdminAction(r.o, r.s.who)).length,
    completed: rows.filter((r) => isDone(r.o.status)).length,
    cancelled: rows.filter((r) => isCancelled(r.o.status)).length,
  };
  const today = new Date().toDateString();
  const todayCount = rows.filter((r) => new Date(r.o.createdAt).toDateString() === today).length;

  const needle = q.trim().toLowerCase();
  const shown = rows.filter(({ o, s }) => {
    if (filter === "shop" && !isShopAction(o)) return false;
    if (filter === "in_progress" && !isInProgress(o, s.who)) return false;
    if (filter === "admin" && !isAdminAction(o, s.who)) return false;
    if (filter === "completed" && !isDone(o.status)) return false;
    if (filter === "cancelled" && !isCancelled(o.status)) return false;
    if (!needle) return true;
    const hay = [displayOrderNumber(o), o.orderNumber, o.seller?.storeName, o.sellerInfo?.storeName, o.seller?.name, o.buyer?.name, o.customerInfo?.name, o.buyer?.email].join(" ").toLowerCase();
    return hay.includes(needle);
  });
  const method = (o: any) => isPickupOrder(o) ? (String(o.deliveryZoneId || "").trim() ? "Pickup station" : "Pick up at shop") : (!internalRiders ? (isVipBusOrder(o) ? "VIP bus" : "Yango / Bolt") : "Delivery");
  const exportRows = shown.map(({ o, s }) => ({
    order_number: displayOrderNumber(o),
    order_id: o.id,
    created_at: o.createdAt || "",
    seller: o.seller?.storeName || o.sellerInfo?.storeName || o.seller?.name || "",
    buyer: o.buyer?.name || o.customerInfo?.name || "",
    status: s.label,
    payment_status: o.paymentStatus || "",
    delivery_method: method(o),
    subtotal: Number(o.subtotal || 0),
    delivery_fee: Number(o.deliveryFee || 0),
    processing_fee: Number(o.processingFee || 0),
    total: Number(o.total || 0),
    payment_reference: o.paymentReference || "",
  }));

  const stat = (v: string, l: string) => (
    <div style={{ padding: 12, border: `1px solid ${p.line}`, borderRadius: 14, minWidth: 0 }}>
      <div style={{ fontSize: v.length > 7 ? 15 : 18, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "22px" }}>{v}</div>
      <div style={{ fontSize: 12, color: p.soft, marginTop: 2 }}>{l}</div>
    </div>
  );

  return (
    <MobileSellerShell title="Orders" testId="m-admin-orders">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, padding: "6px 24px 0" }}>
        {stat(String(todayCount), "Today")}
        {stat(String(counts.admin), "Need admin")}
        {stat(`GH₵${Math.round(Number(revenue) || 0).toLocaleString("en-GH")}`, "Revenue")}
      </div>
      <div style={{ margin: "10px 24px 0", height: 44, borderRadius: 22, background: p.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
        <Ico d={MI.search} size={18} color={p.faint} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order, shop or buyer" aria-label="Search orders"
          style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", color: p.ink, fontSize: 16, outline: "none", fontFamily: "inherit" }} />
      </div>
      <Pills items={[
        { value: "all", label: "All", count: counts.all },
        { value: "shop", label: "Shop to act", count: counts.shop },
        { value: "in_progress", label: "In progress", count: counts.in_progress },
        { value: "admin", label: "Admin to act", count: counts.admin },
        { value: "completed", label: "Completed", count: counts.completed },
        { value: "cancelled", label: "Cancelled", count: counts.cancelled },
      ]} value={filter} onChange={(v) => setFilter(v as Filter)} />
      <div style={{ padding: "8px 24px 0" }}>
        <DataExportButtons
          title="Admin orders"
          fileName="admin-orders"
          reportType="admin_orders"
          columns={[
            { key: "order_number", label: "Order" }, { key: "order_id", label: "Order ID" },
            { key: "created_at", label: "Created" }, { key: "seller", label: "Seller" },
            { key: "buyer", label: "Buyer" }, { key: "status", label: "Status" },
            { key: "payment_status", label: "Payment status" }, { key: "delivery_method", label: "Delivery method" },
            { key: "subtotal", label: "Subtotal", alignRight: true }, { key: "delivery_fee", label: "Delivery fee", alignRight: true },
            { key: "processing_fee", label: "Processing fee", alignRight: true }, { key: "total", label: "Total", alignRight: true },
            { key: "payment_reference", label: "Payment reference" },
          ]}
          rows={exportRows}
          disabled={isLoading}
        />
      </div>
      {followUpLoadError && (
        <div role="alert" style={{ margin: "8px 24px", color: p.ink, fontSize: 13 }}>
          Receipt follow-ups could not be loaded. Refresh the orders page to try again.
        </div>
      )}
      {isLoading && rows.length === 0 ? <Spinner /> : shown.length === 0 ? (
        <EmptyState icon={MI.package} title="No orders here" text={needle ? "Try another search." : "Orders will show here."} />
      ) : (
        <div style={{ padding: "4px 24px 0" }}>
          {shown.map(({ o, s }, i) => (
            <button key={o.id} type="button" onClick={() => navigate(`/admin/orders/${o.id}/action`)} data-testid={`m-admin-order-${o.id}`}
              style={{ width: "100%", padding: "14px 0", border: "none", borderBottom: i === shown.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", cursor: "pointer", font: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, wordBreak: "break-all" }}>#{displayOrderNumber(o)}</div>
              <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>
                {o.seller?.storeName || o.sellerInfo?.storeName || o.seller?.name || "Shop"} → {o.buyer?.name || o.customerInfo?.name || "Buyer"} · {method(o)}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 6 }}>
                <span style={{ minWidth: 0 }}>
                  <StatusBadge tone={followUpIds.has(o.id) ? "no" : s.tone}>
                    {followUpIds.has(o.id) ? "Receipt follow-up" : s.label}
                  </StatusBadge>
                  {followUpIds.has(o.id)
                    ? <span style={{ fontSize: 12.5, color: p.faint }}> · Call buyer to confirm receipt</span>
                    : s.who !== "none" && <span style={{ fontSize: 12.5, color: p.faint }}> · {s.next.toLowerCase()}</span>}
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, flexShrink: 0 }}>{ghs(Number(o.total))}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </MobileSellerShell>
  );
}
