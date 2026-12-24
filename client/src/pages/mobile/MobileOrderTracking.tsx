import { useEffect, type ReactNode } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation, useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Socket } from "socket.io-client";
import { connectRealtime } from "@/lib/realtimeSocket";
import { Bike, Bus, Car, Check, CreditCard, Headphones, MapPin, Phone, QrCode, Store, Truck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { goBack } from "@/lib/navigation";
import { fetchSameOriginJson } from "@/lib/queryClient";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useJitsiCallContext } from "@/contexts/JitsiCallContext";
import QRCodeDisplay from "@/components/QRCodeDisplay";
import RateYourItems from "@/components/RateYourItems";
import { SubpageLabel, SubpageShell, SUB_F, SUB_TEAL, subpageColors, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { DELIVERY_COPY, formatGhanaPhone } from "@/lib/deliveryLocation";
import { deliveryCopyKey } from "@/pages/mobile/MobileOrderPlaced";
import { isPaymentSettled, orderFlow, orderPaymentNotice, stepIndex, STEP_NAMES, buyerStepLines } from "@shared/orderSteps";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { canBuyerConfirmOrderReceived } from "@/lib/receiptConfirmation";

/*
 * Phone "Track order" page for shop orders (approved 28 Nov 2026,
 * docs/design/location-checkout-20261128). Food orders keep their own tracker.
 * Steps follow the customer status names used on desktop tracking.
 */

interface TrackItem {
  productId: string;
  productName?: string | null;
  quantity: number;
  price: string | number;
  selectedColor?: string | null;
  selectedSize?: string | null;
  image?: string | null;
}

interface TrackOrder {
  id: string;
  orderNumber: string;
  buyerId?: string | null;
  status: string;
  paymentStatus?: string | null;
  sellerId?: string | null;
  deliveryMethod?: string | null;
  externalDeliveryType?: string | null;
  externalDeliveryByBus?: boolean | null;
  deliveryAddress?: string | null;
  deliveryPhone?: string | null;
  subtotal?: string | number;
  couponCode?: string | null;
  couponDiscount?: string | number | null;
  deliveryFee?: string | number;
  processingFee?: string | number;
  total?: string | number;
  qrCode?: string | null;
  deliveryOtp?: string | null;
  pickupOtp?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  deliveredAt?: string | null;
  items?: TrackItem[];
  sellerInfo?: { storeName?: string | null; name?: string | null } | null;
  riderInfo?: { name?: string | null; phone?: string | null; vehicleType?: string | null; vehiclePlateNumber?: string | null } | null;
  pickupStationInfo?: { name?: string | null; locationLabel?: string | null; city?: string | null; region?: string | null } | null;
}

interface HistoryEntry {
  toStatus: string;
  createdAt?: string | null;
}

type Kind = "third_party" | "bus" | "pickup" | "rider";

function money(value: unknown) {
  const n = parseFloat(String(value ?? 0));
  return Number.isFinite(n) ? n : 0;
}

function when(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

export default function MobileOrderTracking() {
  const [, p1] = useRoute<{ id: string }>("/orders/:id");
  const [, p2] = useRoute<{ id: string }>("/track/:id");
  const [location, navigate] = useLocation();
  const orderId = p1?.id || p2?.id || new URLSearchParams(location.split("?")[1] || "").get("orderId") || "";
  const { user } = useAuth();
  const { formatPrice } = useLanguage();
  const { isExternalRiderSystemEnabled } = usePlatformSettings();
  const jitsiCall = useJitsiCallContext();
  const isDark = useSubpageDark();
  const c = subpageColors(isDark);

  const { data: order, isLoading, refetch } = useQuery<TrackOrder>({
    queryKey: [`/api/orders/${orderId}`],
    queryFn: () => fetchSameOriginJson<TrackOrder>(`/api/orders/${orderId}`),
    enabled: !!orderId,
    refetchInterval: 20_000,
  });
  const { data: history = [] } = useQuery<HistoryEntry[]>({
    queryKey: [`/api/orders/${orderId}/status-history`],
    queryFn: () => fetchSameOriginJson<HistoryEntry[]>(`/api/orders/${orderId}/status-history`).catch(() => [] as HistoryEntry[]),
    enabled: !!orderId,
    refetchInterval: 30_000,
  });
  const { data: store } = useQuery<{ name?: string; location?: string | null }>({
    queryKey: ["/api/stores/by-seller", order?.sellerId],
    enabled: !!order?.sellerId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => fetchSameOriginJson(`/api/stores/by-seller/${encodeURIComponent(order!.sellerId!)}`),
  });

  const confirmReceived = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", `/api/orders/${orderId}/confirm-received`, {});
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || "Couldn't save. Please try again.");
      return r.json();
    },
    onSuccess: () => {
      void refetch();
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    },
  });

  useEffect(() => {
    if (!user?.id || !orderId) return;
    const socket: Socket = connectRealtime({ withCredentials: true });
    socket.on("connect", () => socket.emit("join", user.id));
    const refresh = () => void refetch();
    socket.on("order_status_changed", refresh);
    socket.on("order_updated", refresh);
    return () => { socket.disconnect(); };
  }, [user?.id, orderId, refetch]);

  if (!order) {
    return (
      <SubpageShell title="Track order" isDark={isDark} onBack={() => goBack("/orders")}>
        <p style={{ padding: "40px 24px", textAlign: "center", color: c.soft, fontSize: 15 }}>{isLoading ? "Loading your order…" : "We couldn't find this order."}</p>
      </SubpageShell>
    );
  }

  const kind: Kind = deliveryCopyKey(order, isExternalRiderSystemEnabled);
  const copy = DELIVERY_COPY[kind];
  const shopName = order.sellerInfo?.storeName || store?.name || order.sellerInfo?.name || "Shop";
  const status = String(order.status || "").toLowerCase();
  const cancelled = status === "cancelled" || status === "disputed";
  // Same steps and words as the seller sees (shared/orderSteps.ts).
  const flow = orderFlow(order, !isExternalRiderSystemEnabled);
  const titles = STEP_NAMES[flow];
  const last = titles.length - 1;
  const rawStep = stepIndex(order, flow);
  const paymentNotice = cancelled ? null : orderPaymentNotice(order);
  const waitingForPayment = rawStep === -2;
  const paymentDisplayLabel = cancelled
    ? "Cancelled"
    : paymentNotice?.label || (isPaymentSettled(order) ? "Paid" : "Payment status unavailable");
  const canContinuePayment = ["pending", "failed"].includes(String(order.paymentStatus || "").toLowerCase());
  const current = Math.max(0, rawStep);
  const stepTimes = titles.map((_, index) => {
    if (index === 0) return order.createdAt;
    const hit = history.find((h) => stepIndex({ ...order, status: h.toStatus }, flow) >= index);
    return hit?.createdAt || null;
  });
  const subs = buyerStepLines(flow, order);
  const finished = !cancelled && current >= last;
  const statusLabel = cancelled
    ? (status === "disputed" ? "Problem reported" : "Cancelled")
    : waitingForPayment
      ? paymentNotice?.label || "Payment required"
      : titles[current];
  const statusColor = cancelled || paymentNotice?.label === "Payment failed"
    ? (isDark ? "#F28B82" : "#B3261E")
    : waitingForPayment
      ? (isDark ? "#FDD663" : "#A35A00")
      : finished
        ? "#1E7E34"
        : current === 0
          ? c.soft
          : "#A35A00";
  // Shop-booked delivery on its way: the buyer confirms they have it.
  const canConfirmReceived =
    user?.role === "buyer" &&
    order.buyerId === user.id &&
    !cancelled &&
    !waitingForPayment &&
    canBuyerConfirmOrderReceived(order);
  // In-app call with the rider during a delivery (KiyuMart riders on). The call
  // screen shows the rider's photo and name only; numbers stay private.
  const riderId = (order as any).riderId as string | undefined;
  const canCallRider = !cancelled && !isExternalRiderSystemEnabled && Boolean(riderId) &&
    ["assigned", "rider_arrived", "picked_up", "in_transit", "en_route"].includes(String(order.status || "").toLowerCase());
  const MethodIcon = kind === "third_party" ? Car : kind === "bus" ? Bus : kind === "rider" ? Bike : Store;
  const pickupWhere = order.pickupStationInfo?.name
    ? [order.pickupStationInfo.name, order.pickupStationInfo.locationLabel || [order.pickupStationInfo.city, order.pickupStationInfo.region].filter(Boolean).join(", ")].filter(Boolean).join(" · ")
    : store?.location || "";
  const code = kind === "pickup" ? order.pickupOtp || order.deliveryOtp : order.deliveryOtp || order.pickupOtp;
  const showCode = !cancelled && !waitingForPayment && (kind === "pickup" || kind === "rider") && (order.qrCode || code) && !finished;
  const items = Array.isArray(order.items) ? order.items : [];
  const coupon = money(order.couponDiscount);
  const fee = money(order.deliveryFee);

  const section = (children: ReactNode) => (
    <div style={{ margin: "0 24px", display: "flex", gap: 14, alignItems: "flex-start", padding: "6px 0 14px", borderBottom: `1px solid ${c.line}` }}>{children}</div>
  );
  const row = (label: string, value: string, opts: { color?: string; bold?: boolean } = {}) => (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", fontSize: opts.bold ? 17 : 15, fontWeight: opts.bold ? 700 : 400 }}>
      <span>{label}</span>
      <span style={{ color: opts.color ?? c.ink }}>{value}</span>
    </div>
  );

  return (
    <SubpageShell title="Track order" isDark={isDark} onBack={() => goBack("/orders")} testId="mobile-order-tracking">
      <div style={{ padding: "4px 24px 0" }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>#{displayOrderNumber(order)}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: c.soft, marginTop: 4 }}>
          <Store size={16} color={c.soft} aria-hidden="true" />
          {shopName} · {paymentDisplayLabel} · {new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
        </div>
        <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: statusColor }}>{statusLabel}</div>
      </div>

      <SubpageLabel isDark={isDark}>Progress</SubpageLabel>
      {waitingForPayment ? (
        <div
          role="status"
          data-testid="mobile-payment-required"
          style={{ margin: "4px 24px 0", padding: 16, borderRadius: 14, border: `1px solid ${c.line}`, background: c.bg }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <CreditCard size={20} color={statusColor} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: statusColor }}>{paymentNotice?.label || "Payment required"}</div>
              <div style={{ marginTop: 4, fontSize: 13, color: c.soft, lineHeight: 1.45 }}>
                {paymentNotice?.message || "Complete payment before the shop can start preparing this order."}
              </div>
            </div>
          </div>
          {canContinuePayment && (
            <button
              type="button"
              onClick={() => navigate(`/payment/${encodeURIComponent(order.id)}`)}
              style={{ width: "100%", height: 44, marginTop: 14, border: 0, borderRadius: 22, background: SUB_TEAL, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: SUB_F }}
            >
              {String(order.paymentStatus).toLowerCase() === "failed" ? "Retry payment" : "Continue to payment"}
            </button>
          )}
        </div>
      ) : (
      <div style={{ padding: "4px 24px 0" }}>
        {titles.map((title, index) => {
          const done = !cancelled && (index < current || (index === current && finished));
          const now = !cancelled && index === current && !finished;
          const last = index === titles.length - 1;
          const faded = !done && !now;
          return (
            <div key={title} style={{ display: "flex", gap: 14, minHeight: last ? 44 : 62 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                {done ? (
                  <span style={{ width: 22, height: 22, borderRadius: 11, background: SUB_TEAL, display: "grid", placeItems: "center" }}><Check size={14} color="#FFFFFF" strokeWidth={3} /></span>
                ) : now ? (
                  <span style={{ width: 22, height: 22, borderRadius: 11, border: `2px solid ${SUB_TEAL}`, boxSizing: "border-box", display: "grid", placeItems: "center" }}><span style={{ width: 10, height: 10, borderRadius: 5, background: SUB_TEAL }} /></span>
                ) : (
                  <span style={{ width: 22, height: 22, borderRadius: 11, border: `2px solid ${c.border}`, boxSizing: "border-box" }} />
                )}
                {!last && <span style={{ flex: 1, width: 2, background: done ? SUB_TEAL : c.line, margin: "2px 0" }} />}
              </div>
              <div style={{ paddingTop: 1 }}>
                <div style={{ fontSize: 15, fontWeight: now ? 700 : 500, color: faded ? c.faint : c.ink }}>{title}</div>
                <div style={{ fontSize: 13, color: c.soft, marginTop: 2 }}>
                  {[!faded ? when(stepTimes[index]) : "", subs[index]].filter(Boolean).join(" · ")}
                </div>
              </div>
            </div>
          );
        })}
        {canCallRider && (
          <button type="button" data-testid="button-call-rider" disabled={jitsiCall.isStarting || jitsiCall.inCall}
            onClick={() => void jitsiCall.startCall(riderId!, "voice", order.id)}
            style={{ margin: "6px 0 4px", width: "100%", height: 48, borderRadius: 24, border: `1.5px solid ${SUB_TEAL}`, background: "transparent", color: SUB_TEAL, fontSize: 15, fontWeight: 700, fontFamily: SUB_F, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Phone size={18} /> Call your rider
          </button>
        )}
        {canConfirmReceived && (
          <div style={{ margin: "6px 0 4px", padding: 14, border: `1px solid ${c.line}`, borderRadius: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Got your parcel?</div>
            <div style={{ fontSize: 13, color: c.soft, marginTop: 2, lineHeight: 1.45 }}>Let the shop know it arrived safely.</div>
            <button type="button" data-testid="button-confirm-received" onClick={() => confirmReceived.mutate()} disabled={confirmReceived.isPending}
              style={{ marginTop: 12, width: "100%", height: 48, borderRadius: 24, border: "none", background: SUB_TEAL, color: "#fff", fontSize: 15, fontWeight: 700, fontFamily: SUB_F, cursor: "pointer", opacity: confirmReceived.isPending ? 0.6 : 1 }}>
              {confirmReceived.isPending ? "Saving…" : "I've got my parcel"}
            </button>
            {confirmReceived.isError && <div style={{ fontSize: 13, color: "#B3261E", marginTop: 8 }}>{(confirmReceived.error as Error)?.message}</div>}
          </div>
        )}
        {cancelled && <p style={{ margin: "4px 0 0", fontSize: 14, color: "#B3261E" }}>This order was {statusLabel.toLowerCase()}. Contact support if you need help.</p>}
      </div>
      )}

      {showCode && (
        <>
          <SubpageLabel isDark={isDark}>{kind === "pickup" ? "Pickup code" : "Delivery code"}</SubpageLabel>
          {section(
            <>
              <QrCode size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, color: c.soft, lineHeight: 1.45 }}>
                  {kind === "pickup" ? "Show this when you collect your order." : "Show this to the rider when your parcel arrives."}
                </div>
                {order.qrCode && <div style={{ marginTop: 10, display: "inline-block" }}><QRCodeDisplay value={order.qrCode} size={140} title="" description="" /></div>}
                {code && <div style={{ marginTop: 8, fontSize: 22, fontWeight: 700, letterSpacing: 4 }}>{code}</div>}
              </div>
            </>,
          )}
        </>
      )}

      <SubpageLabel isDark={isDark}>{kind === "pickup" ? "Pickup" : "Delivery"}</SubpageLabel>
      {section(
        <>
          {kind === "pickup" ? <Store size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} /> : <Truck size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} />}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              {kind === "pickup" ? (order.pickupStationInfo?.name ? "Collect at the pickup point" : `Collect at ${shopName}`) : kind === "rider" ? "KiyuMart rider" : `Booked by ${shopName}`}
            </div>
            <div style={{ fontSize: 13, color: c.soft, marginTop: 3, lineHeight: 1.45 }}>
              {kind === "pickup"
                ? pickupWhere || "The shop will tell you when it's ready to collect."
                : kind === "rider"
                  ? order.riderInfo?.name && current >= 1
                    ? [order.riderInfo.name, order.riderInfo.vehicleType, order.riderInfo.vehiclePlateNumber].filter(Boolean).join(" · ")
                    : "A rider will be assigned when your parcel is ready."
                  : kind === "bus"
                    ? "The shop books the bus and contacts you. You pay the bus fee before it's sent, then collect your parcel at the station."
                    : "The shop books a Yango or Bolt rider. Your items are paid; you pay the rider for delivery when they arrive."}
            </div>
          </div>
        </>,
      )}

      {kind !== "pickup" && (
        <>
          <SubpageLabel isDark={isDark}>Deliver to</SubpageLabel>
          {section(
            <>
              <MapPin size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{order.deliveryAddress || "—"}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginTop: 8 }}><MethodIcon size={18} color={c.ink} strokeWidth={1.75} />{copy.short}</div>
                {order.deliveryPhone && <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginTop: 6 }}><Phone size={18} color={c.ink} strokeWidth={1.75} />{formatGhanaPhone(order.deliveryPhone)}</div>}
              </div>
            </>,
          )}
        </>
      )}

      <SubpageLabel isDark={isDark}>Items</SubpageLabel>
      <div style={{ margin: "0 24px", borderBottom: `1px solid ${c.line}`, paddingBottom: 6 }}>
        {items.map((item, index) => (
          <div key={`${item.productId}-${index}`} style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0" }}>
            {item.image ? <img src={item.image} alt="" style={{ width: 52, height: 64, borderRadius: 10, objectFit: "cover", flexShrink: 0, background: c.fieldRO }} /> : <span style={{ width: 52, height: 64, borderRadius: 10, background: c.fieldRO, flexShrink: 0 }} />}
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.productName || "Item"}</span>
              <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{[item.selectedSize ? `Size ${item.selectedSize}` : "", item.selectedColor || "", `Qty ${item.quantity}`].filter(Boolean).join(" · ")}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{formatPrice(money(item.price) * (Number(item.quantity) || 0))}</span>
          </div>
        ))}
      </div>

      {finished && (
        <div id="rate">
          <RateYourItems variant="mobile" isDark={isDark} items={items.map((it) => ({ productId: it.productId, name: it.productName || "Item", image: it.image }))} />
        </div>
      )}

      <SubpageLabel isDark={isDark}>Payment</SubpageLabel>
      <div style={{ padding: "0 24px" }}>
        {row("Items", formatPrice(money(order.subtotal)))}
        {coupon > 0 && row(order.couponCode ? `Shop coupon (${order.couponCode})` : "Shop coupon", `−${formatPrice(coupon)}`, { color: SUB_TEAL })}
        {fee > 0 && row("Delivery", formatPrice(fee))}
        {money(order.processingFee) > 0 && row("Paystack (charges)", formatPrice(money(order.processingFee)))}
        <div style={{ borderTop: `1px solid ${c.line}`, marginTop: 6, paddingTop: 6 }} />
        {row(paymentDisplayLabel, formatPrice(money(order.total)), { bold: true, color: paymentNotice ? statusColor : undefined })}
      </div>

      <div style={{ padding: "20px 24px 0" }}>
        <button type="button" onClick={() => navigate("/support")} style={{ width: "100%", height: 52, border: `1.5px solid ${SUB_TEAL}`, borderRadius: 26, background: c.bg, color: SUB_TEAL, fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", fontFamily: SUB_F }}>
          <Headphones size={20} color={SUB_TEAL} aria-hidden="true" />
          Need help with this order?
        </button>
        <button type="button" onClick={() => navigate(`/support?subject=${encodeURIComponent(`Report ${shopName} · order #${displayOrderNumber(order)}`)}`)} style={{ width: "100%", marginTop: 10, border: 0, background: "transparent", color: c.soft, fontSize: 14, cursor: "pointer", padding: 8, fontFamily: SUB_F }}>
          Report a problem with this shop
        </button>
      </div>
    </SubpageShell>
  );
}
