import { useQueries, useQuery } from "@tanstack/react-query";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation } from "wouter";
import { CheckCircle2, ChevronRight, Info, Store } from "lucide-react";
import { fetchSameOriginJson } from "@/lib/queryClient";
import { useLanguage } from "@/contexts/LanguageContext";
import { SubpageLabel, SubpagePrimary, SUB_F, SUB_TEAL, subpageColors, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { DELIVERY_COPY } from "@/lib/deliveryLocation";

/*
 * Phone "Order placed" screen (approved 28 Nov 2026,
 * docs/design/location-checkout-20261128). One row per shop's parcel from the
 * same checkout, each opening Track order.
 */

interface PlacedOrder {
  id: string;
  orderNumber: string;
  total: string | number;
  deliveryMethod?: string | null;
  externalDeliveryType?: string | null;
  externalDeliveryByBus?: boolean | null;
  deliveryPhone?: string | null;
  checkoutSessionId?: string | null;
  createdAt?: string;
  items?: Array<{ quantity: number }>;
  sellerInfo?: { storeName?: string | null; name?: string | null } | null;
}

export function deliveryCopyKey(order: { deliveryMethod?: string | null; externalDeliveryType?: string | null; externalDeliveryByBus?: boolean | null }, externalMode: boolean) {
  const method = String(order.deliveryMethod || "").toLowerCase();
  if (method === "pickup" || method === "store_pickup") return "pickup" as const;
  if (String(order.externalDeliveryType || "").toLowerCase() === "bus" || order.externalDeliveryByBus || method === "bus") return "bus" as const;
  if (externalMode || String(order.externalDeliveryType || "").toLowerCase() === "third_party") return "third_party" as const;
  return "rider" as const;
}

export default function MobileOrderPlaced({ order, externalMode }: { order: PlacedOrder; externalMode: boolean }) {
  const [, navigate] = useLocation();
  const { formatPrice } = useLanguage();
  const isDark = useSubpageDark();
  const c = subpageColors(isDark);

  // Other shops' orders from the same checkout.
  const { data: myOrders = [] } = useQuery<PlacedOrder[]>({
    queryKey: ["/api/orders", "placed-session", order.checkoutSessionId],
    enabled: !!order.checkoutSessionId,
    queryFn: () => fetchSameOriginJson<PlacedOrder[]>("/api/orders"),
    staleTime: 0,
  });
  const sessionIds = order.checkoutSessionId
    ? Array.from(new Set([order.id, ...myOrders.filter((o) => o.checkoutSessionId === order.checkoutSessionId).map((o) => o.id)]))
    : [order.id];
  const details = useQueries({
    queries: sessionIds.map((id) => ({
      queryKey: [`/api/orders/${id}`],
      queryFn: () => fetchSameOriginJson<PlacedOrder>(`/api/orders/${id}`),
      initialData: id === order.id ? order : undefined,
      staleTime: 30_000,
    })),
  });
  const parcels = details.map((q, i) => q.data || ({ id: sessionIds[i], orderNumber: "", total: 0 } as PlacedOrder));
  const paid = parcels.reduce((sum, o) => sum + (parseFloat(String(o.total ?? 0)) || 0), 0);
  const kinds = parcels.map((p) => deliveryCopyKey(p.deliveryMethod ? p : order, externalMode));
  const sameWay = kinds.every((k) => k === kinds[0]);
  const copy = DELIVERY_COPY[kinds[0] || deliveryCopyKey(order, externalMode)];

  return (
    <div data-testid="mobile-order-placed" style={{ minHeight: "100dvh", background: c.bg, color: c.ink, fontFamily: SUB_F, paddingBottom: "max(96px, calc(80px + env(safe-area-inset-bottom)))" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "calc(72px + env(safe-area-inset-top, 0px)) 32px 0" }}>
        <CheckCircle2 size={72} color={SUB_TEAL} strokeWidth={1.5} aria-hidden="true" />
        <h1 style={{ fontSize: 24, fontWeight: 700, margin: "20px 0 0" }}>Payment received</h1>
        <p style={{ fontSize: 15, color: c.soft, margin: "8px 0 0", lineHeight: 1.5 }}>
          {formatPrice(paid)} paid. {parcels.length > 1 ? `Your order has gone to ${parcels.length} shops to prepare.` : "Your order has gone to the shop to prepare."}
        </p>
      </div>

      <SubpageLabel isDark={isDark}>What happens next</SubpageLabel>
      <div style={{ padding: "0 24px" }}>
        {parcels.map((parcel, index) => {
          const count = Array.isArray(parcel.items) ? parcel.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0;
          const shopName = parcel.sellerInfo?.storeName || parcel.sellerInfo?.name || "Shop";
          return (
            <button
              key={parcel.id}
              type="button"
              onClick={() => navigate(`/orders/${parcel.id}`)}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 16, minHeight: 56, padding: 0, border: 0, background: "transparent", textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}
            >
              <Store size={22} color={c.ink} strokeWidth={1.75} aria-hidden="true" />
              <span style={{ flex: 1, minHeight: 56, display: "flex", alignItems: "center", gap: 8, borderBottom: index < parcels.length - 1 ? `1px solid ${c.line}` : "none" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 16 }}>{shopName}</span>
                  <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>
                    {parcels.length > 1 ? `Parcel ${index + 1}` : "Your parcel"}
                    {count ? ` · ${count} ${count === 1 ? "item" : "items"}` : ""}
                    {` · ${DELIVERY_COPY[kinds[index]].title}`}
                  </span>
                </span>
                {parcel.orderNumber && <span style={{ fontSize: 13, color: c.faint }}>#{displayOrderNumber(parcel)}</span>}
                <ChevronRight size={18} color={c.chev} aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 10, margin: "16px 24px 0", fontSize: 13, color: c.soft, lineHeight: 1.5 }}>
        <Info size={18} color={c.faint} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <span>{sameWay ? copy.after : "Each parcel arrives the way you chose. You pay a rider or the bus for delivery directly; pickups are free."}</span>
      </div>

      <SubpagePrimary top={28} onClick={() => navigate(parcels.length === 1 ? `/orders/${parcels[0].id}` : "/orders")}>
        {parcels.length === 1 ? "Track my order" : "Track my orders"}
      </SubpagePrimary>
      <div style={{ textAlign: "center", paddingTop: 12 }}>
        <button type="button" onClick={() => navigate("/")} style={{ border: 0, background: "transparent", fontSize: 15, color: SUB_TEAL, fontWeight: 600, cursor: "pointer", padding: 8, fontFamily: SUB_F }}>
          Continue shopping
        </button>
      </div>
    </div>
  );
}
