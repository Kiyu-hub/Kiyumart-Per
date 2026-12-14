import { sellerStep } from "@shared/orderSteps";
import { canGoBackInApp, goBack } from "@/lib/navigation";
import { displayOrderNumber } from "@/lib/orderNumber";
import PickupVerificationScanner from "@/components/PickupVerificationScanner";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiRequest, fetchApiJson, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Search, Eye, Package, ShoppingBag, Store, Clock3, Truck, CheckCircle2, CalendarDays, DollarSign } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { DataExportButtons } from "@/components/DataExportButtons";
import type { Socket } from "socket.io-client";
import { connectRealtime } from "@/lib/realtimeSocket";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, SectionLabel, Pills, StatusBadge, PrimaryButton, EmptyState, Spinner, Ico, MI, MTEAL, sellerPalette, shortWhen, type BadgeTone } from "@/components/mobile/MobileSellerShell";

interface Order {
  id: string;
  orderNumber: string;
  buyerId: string;
  total: string;
  status: string;
  deliveryMethod?: string;
  externalDeliveryType?: string | null;
  externalDeliveryByBus?: boolean | null;
  riderId?: string | null;
  paymentStatus: string;
  paymentReference?: string | null;
  subtotal?: string | number | null;
  deliveryFee?: string | number | null;
  couponDiscount?: string | number | null;
  processingFee?: string | number | null;
  createdAt: string;
  deliveryPhone?: string;
  deliveryAddress?: string;
  buyer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  items?: Array<{
    productId: string;
    productName: string;
    quantity: number;
    price?: string;
    selectedColor?: string | null;
    selectedSize?: string | null;
    image?: string | null;
  }>;
  /** Buyer name, phone and address for the parcel (seller view, paid open orders). */
  parcelLabel?: { name?: string | null; phone?: string | null; address?: string | null; city?: string | null } | null;
  customerInfo?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string | null;
  };
  seller?: {
    id?: string | null;
    name?: string | null;
    storeName?: string | null;
  };
  pickupStationInfo?: {
    id?: string | null;
    name?: string | null;
    address?: string | null;
    area?: string | null;
    city?: string | null;
    region?: string | null;
    locationLabel?: string | null;
    pickupAgentName?: string | null;
    pickupAgentPhone?: string | null;
  } | null;
  riderInfo?: {
    id: string;
    name: string | null;
    phone: string | null;
    vehicleType: string | null;
    vehiclePlateNumber: string | null;
    rating: string | number | null;
  } | null;
}

interface SellerAnalytics {
  totalRevenue?: number;
  sellerSettlementTotal?: number | string;
  completedRevenue?: number;
  totalOrders?: number;
}

type OrderContext = "seller" | "buyer";
type SellerOrderFlowFilter =
  | "all"
  | "action_required"
  | "pending_fulfillment"
  | "pickup"
  | "delivery"
  | "completed"
  | "cancelled";


/** VIP bus delivery (bus to other regions), booked by the shop like Yango/Bolt. */
const isVipBusOrder = (order: any) =>
  String(order?.externalDeliveryType || "").toLowerCase().trim() === "bus" || order?.externalDeliveryByBus === true;

/** Statuses from packing onward: the seller needs the buyer's details on the parcel. */
const PARCEL_LABEL_STATUSES = new Set(["packaged", "ready", "searching_rider", "assigned", "rider_arrived", "external_dispatch_arranged", "picked_up", "in_transit", "en_route"]);

/** "Write on the parcel" card: buyer full name, phone and delivery address (owner, 6 Dec 2026). */
function ParcelLabelCard({ order, pickup, dark }: { order: { orderNumber?: string; displayOrderNumber?: string; status?: string; parcelLabel?: Order["parcelLabel"] } & Record<string, any>; pickup: boolean; dark?: boolean }) {
  const label = order.parcelLabel;
  const [copied, setCopied] = useState(false);
  if (!label || !PARCEL_LABEL_STATUSES.has(String(order.status || "").toLowerCase())) return null;
  const line = "rgba(127,127,127,.25)";
  const soft = dark ? "rgba(255,255,255,.65)" : "#5F5F5F";
  const where = [label.address, label.city].filter(Boolean).join(", ");
  const text = [`Order ${displayOrderNumber(order as any)}`, label.name, label.phone, pickup ? "Collecting at the shop" : where].filter(Boolean).join("\n");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };
  const row = (k: string, v: React.ReactNode) => (
    <div style={{ display: "flex", gap: 12, padding: "8px 0", borderTop: `1px solid ${line}`, fontSize: 15 }}>
      <span style={{ width: 82, flexShrink: 0, color: soft, fontSize: 13, paddingTop: 2 }}>{k}</span>
      <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word", fontWeight: 600 }}>{v}</span>
    </div>
  );
  return (
    <div data-testid="parcel-label" style={{ border: `1.5px dashed ${line}`, borderRadius: 14, padding: "12px 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>{pickup ? "Buyer collecting" : "Write on the parcel"}</span>
        <button type="button" onClick={copy} style={{ border: "none", background: "transparent", color: "#00796B", fontWeight: 700, fontSize: 14, cursor: "pointer", padding: 4 }}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {row("Name", label.name || "—")}
      {row("Phone", label.phone ? <a href={`tel:${label.phone}`} style={{ color: "#00796B", textDecoration: "none" }}>{label.phone}</a> : "—")}
      {!pickup && row("Address", where || "—")}
      {row("Order", <span style={{ wordBreak: "break-all" }}>{displayOrderNumber(order as any)}</span>)}
      <div style={{ fontSize: 12, color: soft, marginTop: 6 }}>Only for this delivery. Don't share or reuse the buyer's details.</div>
    </div>
  );
}

export default function SellerOrders() {
  const { user } = useAuth();
  const { formatPrice, t } = useLanguage();
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  const pathname = useMemo(() => location.split("?")[0] || "", [location]);
  const businessOrderPathMatch = useMemo(() => pathname.match(/^\/seller\/orders\/([^/?#]+)/), [pathname]);
  const personalOrderPathMatch = useMemo(() => pathname.match(/^\/seller\/personal-orders\/([^/?#]+)/), [pathname]);
  const orderIdFromPath = businessOrderPathMatch?.[1]
    ? decodeURIComponent(businessOrderPathMatch[1])
    : personalOrderPathMatch?.[1]
      ? decodeURIComponent(personalOrderPathMatch[1])
      : "";
  const pathOrderContext: OrderContext = pathname.startsWith("/seller/personal-orders") ? "buyer" : "seller";
  const urlParams = useMemo(() => new URLSearchParams(location.split("?")[1] || ""), [location]);
  const orderIdFromUrl = orderIdFromPath || urlParams.get("orderId");
  const orderNumberFromUrl = (urlParams.get("orderNumber") || "").trim();
  const contextFromUrl = urlParams.get("context");
  const [searchQuery, setSearchQuery] = useState("");
  const [orderFlowFilter, setOrderFlowFilter] = useState<SellerOrderFlowFilter>("all");
  const [orderContext, setOrderContext] = useState<OrderContext>(
    contextFromUrl === "buyer" ? "buyer" : pathOrderContext,
  );
  const highlightedOrderRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const { isExternalRiderSystemEnabled } = usePlatformSettings();
  const showInternalRiderFeatures = !isExternalRiderSystemEnabled;
  const [packagedItemChecks, setPackagedItemChecks] = useState<Record<string, boolean>>({});
  const { isMobile } = useMobileDevice();

  const normalize = (value?: string) => (value || "").toLowerCase().trim();
  const formatItemSelection = (item?: { selectedColor?: string | null; selectedSize?: string | null }) => {
    const parts = [
      item?.selectedColor ? `Color: ${item.selectedColor}` : null,
      item?.selectedSize ? `Size: ${item.selectedSize}` : null,
    ].filter(Boolean);
    return parts.join(" • ");
  };
  const extractApiErrorMessage = (error: any) => {
    const raw = String(error?.message || "Could not update order status");
    const trimmed = raw.replace(/^\d+:\s*/, "");
    const jsonStart = trimmed.indexOf("{");
    if (jsonStart >= 0) {
      const jsonCandidate = trimmed.slice(jsonStart);
      try {
        const parsed = JSON.parse(jsonCandidate);
        if (typeof parsed?.error === "string" && parsed.error.trim()) {
          return parsed.error;
        }
      } catch {
        // ignore parse errors and return trimmed fallback
      }
    }
    return trimmed;
  };
  const normalizePaymentStatus = (value?: string) => {
    const s = normalize(value);
    if (s === "payment_pending") return "pending";
    if (s === "payment_failed") return "failed";
    if (s === "completed" || s === "paid") return "paid";
    return s || "pending";
  };
  const normalizeExternalOrderStatus = (value?: string) => {
    const status = String(value || "").toLowerCase().trim();
    if (status === "searching_rider" || status === "assigned") {
      return "external_dispatch_arranged";
    }
    if (status === "rider_arrived" || status === "delivered") {
      return "completed";
    }
    if (status === "external_dispatch_arranged") {
      return "external_dispatch_arranged";
    }
    if (["picked_up", "in_transit", "en_route", "arrived"].includes(status)) {
      return "en_route";
    }
    return status;
  };
  const getExternalDeliveryTypeLabel = (orderLike?: { externalDeliveryType?: string | null; externalDeliveryByBus?: boolean | null }) => {
    const normalizedType = String(orderLike?.externalDeliveryType || "").toLowerCase().trim();
    if (normalizedType === "bus" || orderLike?.externalDeliveryByBus) {
      return "Bus to other regions (book the bus)";
    }
    if (normalizedType === "third_party") {
      return "Yango or Bolt rider (book a rider)";
    }
    return "Third-Party Delivery";
  };
  const isPickupMethod = (value?: string) => {
    const method = normalize(value);
    return method === "pickup" || method === "store_pickup" || method === "store pickup";
  };
  const isPaidSellerOrder = (order?: Order) => normalizePaymentStatus(order?.paymentStatus) === "paid";
  const isCompletedSellerOrder = (order?: Order) => {
    const status = normalize(order?.status);
    return status === "completed" || status === "delivered" || (!showInternalRiderFeatures && status === "rider_arrived");
  };
  const isClosedSellerOrder = (order?: Order) => {
    const status = normalize(order?.status);
    return ["completed", "delivered", "cancelled", "failed", "refunded"].includes(status);
  };
  const getSellerFulfillmentMode = (order?: Order) => (isPickupMethod(order?.deliveryMethod) ? "pickup" : "delivery");
  const isPendingFulfillmentSellerOrder = (order?: Order) =>
    isPaidSellerOrder(order) && !isClosedSellerOrder(order);
  const getDisplayDeliveryMethod = (order: Order) => {
    if (isPickupMethod(order.deliveryMethod)) return String((order as any).deliveryZoneId || "").trim() ? "Pickup point" : "Pick up at the shop";
    if (!showInternalRiderFeatures) return getExternalDeliveryTypeLabel(order);
    const method = normalize(order.deliveryMethod);
    if (method === "bus") return "Bus Delivery";
    if (method === "rider") return "Rider Delivery";
    return order.deliveryMethod || "Delivery";
  };
  const getDisplayStatus = (order: Order) => {
    const normalized = showInternalRiderFeatures ? normalize(order.status) : normalizeExternalOrderStatus(order.status);
    if (isPickupMethod(order.deliveryMethod)) {
      if (normalized === "packaged") return "Packaged";
      if (normalized === "ready") return "Ready for Pickup";
      if (["delivered", "completed"].includes(normalized)) return "Completed";
    }
    return normalized.replace(/_/g, " ");
  };
  // One place for what the seller sees for each order status. Labels use the
  // same words as the buyer's tracking page; hints say what the seller does next.
  const getSellerActionState = (order: Order): { label: string; hint: string; className: string; tone: BadgeTone; action: boolean } => {
    // One set of plain-word steps for seller, buyer and admin (shared/orderSteps.ts).
    const C: Record<BadgeTone, string> = {
      act: "text-orange-700 dark:text-orange-300",
      wait: "text-yellow-700 dark:text-yellow-300",
      info: "text-blue-700 dark:text-blue-300",
      ok: "text-green-700 dark:text-green-300",
      no: "text-red-700 dark:text-red-300",
    };
    const step = sellerStep(order as any, showInternalRiderFeatures);
    return { ...step, className: C[step.tone] };
  };
  const requiresSellerAction = (order?: Order) => {
    if (!order) return false;
    return getSellerActionState(order).action;
  };
  const getSellerOrderFlowFilterValue = (order: Order): SellerOrderFlowFilter => {
    const status = normalize(order.status);
    const noActionStatuses = new Set([
      "ready", "ready_for_pickup", "external_dispatch_arranged",
      "searching_rider", "assigned", "rider_arrived", "picked_up",
      "in_transit", "en_route", "arrived", "out_for_delivery", "delivering",
    ]);
    if (status === "cancelled" || status === "disputed") {
      return "cancelled";
    }
    if (isCompletedSellerOrder(order)) {
      return "completed";
    }
    if (noActionStatuses.has(status) && isPendingFulfillmentSellerOrder(order)) {
      return "pending_fulfillment";
    }
    if (requiresSellerAction(order)) {
      return "action_required";
    }
    if (isPendingFulfillmentSellerOrder(order)) {
      return "pending_fulfillment";
    }
    return "all";
  };

  const { data: orders = [], isLoading, refetch } = useQuery<Order[]>({
    queryKey: ["/api/orders", "seller-orders", user?.id, orderContext],
    queryFn: async () => {
      return fetchApiJson<Order[]>(`/api/orders?context=${orderContext}&includeItems=false`);
    },
    enabled: !!user?.id,
    refetchInterval: 8_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const { data: analytics } = useQuery<SellerAnalytics>({
    queryKey: ["/api/analytics", "seller-orders-summary", user?.id],
    queryFn: async () => fetchApiJson<SellerAnalytics>("/api/analytics"),
    enabled: !!user?.id,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const { data: orderDetails, isLoading: isOrderDetailsLoading } = useQuery<Order>({
    queryKey: ["/api/orders", "seller-order-detail", orderIdFromPath, orderContext],
    queryFn: async () => fetchApiJson<Order>(`/api/orders/${encodeURIComponent(orderIdFromPath)}`),
    enabled: !!user?.id && !!orderIdFromPath,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const updateOrderStatusMutation = useMutation({
    mutationFn: async ({ orderId, status, reason }: { orderId: string; status: string; reason: string }) => {
      const res = await apiRequest("PATCH", `/api/orders/${orderId}/status`, { status, reason });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      // Immediately write the new status into both caches so buttons re-evaluate
      // before the background refetch completes. This prevents double-click errors
      // like "Cannot transition from packaged to packaged".
      queryClient.setQueryData<Order>(
        ["/api/orders", "seller-order-detail", variables.orderId, orderContext],
        (old) => (old ? { ...old, status: variables.status as any } : old),
      );
      queryClient.setQueryData<Order[]>(
        ["/api/orders", "seller-orders", user?.id, orderContext],
        (old) => old ? old.map((o) => o.id === variables.orderId ? { ...o, status: variables.status as any } : o) : old,
      );
      toast({ title: "Order updated", description: "Order status was updated successfully." });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey?.[0];
          return typeof key === "string" && key.startsWith("/api/orders");
        },
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pending-orders"] });
    },
    onError: (error: any) => {
      toast({
        title: "Status update failed",
        description: extractApiErrorMessage(error),
        variant: "destructive",
      });
    },
  });

  // Shop-booked delivery: "I've booked the bus / a rider". An order still on
  // "packaged" is moved to "ready" first, so it always works in one tap.
  const bookDeliveryMutation = useMutation({
    mutationFn: async ({ order, bus }: { order: Order; bus: boolean }) => {
      const send = async (status: string, reason: string) => {
        const r = await apiRequest("PATCH", `/api/orders/${order.id}/status`, { status, reason });
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          throw new Error(err?.error || err?.message || "Could not update the order");
        }
        return r.json();
      };
      if (normalize(order.status) === "packaged") await send("ready", "seller_marked_ready_for_external_delivery");
      return send("external_dispatch_arranged", bus ? "seller_booked_vip_bus" : "seller_booked_external_rider");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({ title: "Saved", description: "The buyer can see the update." });
    },
    onError: (error: unknown) => {
      toast({ title: "Couldn't save", description: extractApiErrorMessage(error), variant: "destructive" });
    },
  });

  // For Third-Party Delivery: chain packaged → ready in one tap
  const markThirdPartyReadyMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const r1 = await apiRequest("PATCH", `/api/orders/${orderId}/status`, {
        status: "packaged",
        reason: "seller_packaged_for_external_delivery",
      });
      if (!r1.ok) {
        const err = await r1.json().catch(() => ({}));
        throw new Error(err?.error || err?.message || "Could not mark as packaged");
      }
      const r2 = await apiRequest("PATCH", `/api/orders/${orderId}/status`, {
        status: "ready",
        reason: "seller_marked_ready_for_external_delivery",
      });
      if (!r2.ok) {
        const err = await r2.json().catch(() => ({}));
        throw new Error(err?.error || err?.message || "Could not mark as ready");
      }
      return r2.json();
    },
    onSuccess: (_data, orderId) => {
      queryClient.setQueryData<Order>(
        ["/api/orders", "seller-order-detail", orderId, orderContext],
        (old) => (old ? { ...old, status: "ready" as any } : old),
      );
      queryClient.setQueryData<Order[]>(
        ["/api/orders", "seller-orders", user?.id, orderContext],
        (old) => old ? old.map((o) => o.id === orderId ? { ...o, status: "ready" as any } : o) : old,
      );
      toast({ title: "Order updated", description: "Order marked as packaged and ready for delivery." });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey?.[0];
          return typeof key === "string" && key.startsWith("/api/orders");
        },
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pending-orders"] });
    },
    onError: (error: any) => {
      toast({
        title: "Status update failed",
        description: extractApiErrorMessage(error),
        variant: "destructive",
      });
    },
  });

  const startRiderMatchingMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const res = await apiRequest("POST", `/api/orders/${orderId}/start-rider-matching`, {});
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Rider matching started", description: "Dispatch engine is now finding an eligible rider." });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey?.[0];
          return typeof key === "string" && key.startsWith("/api/orders");
        },
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pending-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/available-riders"] });
    },
    onError: (error: any) => {
      toast({
        title: "Matching failed",
        description: error?.message || "Could not start rider matching",
        variant: "destructive",
      });
    },
  });

  const referencedOrder =
    orders.find(
      (order) =>
        (orderIdFromUrl && order.id === orderIdFromUrl) ||
        (orderNumberFromUrl && order.orderNumber === orderNumberFromUrl),
    ) ?? null;
  const hasReferencedOrderRequest = Boolean(orderIdFromUrl || orderNumberFromUrl);
  const uniqueOrders = Array.from(new Map(orders.map((o) => [o.id, o])).values());
  const sellerVisibleOrders =
    orderContext === "seller"
      ? uniqueOrders.filter((order) => normalizePaymentStatus(order.paymentStatus) === "paid")
      : uniqueOrders;
  const sellerPendingFulfillmentOrders = sellerVisibleOrders.filter((order) =>
    isPendingFulfillmentSellerOrder(order),
  );
  const sellerCompletedFulfillmentOrders = sellerVisibleOrders.filter((order) =>
    isCompletedSellerOrder(order),
  );
  const sellerPickupOrders = sellerPendingFulfillmentOrders.filter((order) =>
    getSellerFulfillmentMode(order) === "pickup",
  );
  const sellerDeliveryOrders = sellerPendingFulfillmentOrders.filter((order) =>
    getSellerFulfillmentMode(order) === "delivery",
  );
  const sellerActionRequiredOrders = sellerVisibleOrders.filter((order) =>
    getSellerOrderFlowFilterValue(order) === "action_required",
  );
  const sellerOrderFlowTabs = [
    { value: "all" as const, label: "All", count: sellerVisibleOrders.length },
    {
      value: "action_required" as const,
      label: "Orders Requiring Action",
      count: sellerActionRequiredOrders.length,
    },
    {
      value: "pending_fulfillment" as const,
      label: "In progress",
      count: sellerPendingFulfillmentOrders.length,
    },
    {
      value: "pickup" as const,
      label: "Pickup",
      count: sellerPickupOrders.length,
    },
    {
      value: "delivery" as const,
      label: "Delivery",
      count: sellerDeliveryOrders.length,
    },
    {
      value: "completed" as const,
      label: "Completed Fulfillment",
      count: sellerCompletedFulfillmentOrders.length,
    },
    {
      value: "cancelled" as const,
      label: "Cancelled",
      count: sellerVisibleOrders.filter((order) => getSellerOrderFlowFilterValue(order) === "cancelled").length,
    },
  ];

  const isTodayOrder = (order: Order) => {
    const created = new Date(order.createdAt);
    if (Number.isNaN(created.getTime())) return false;
    const now = new Date();
    return created.getFullYear() === now.getFullYear() &&
      created.getMonth() === now.getMonth() &&
      created.getDate() === now.getDate();
  };
  const sellerSummaryCards = [
    {
      key: "total",
      label: "Total Orders",
      value: sellerVisibleOrders.length,
      icon: Package,
    },
    {
      key: "pending_fulfillment",
      label: "Pending Fulfillment",
      value: sellerPendingFulfillmentOrders.length,
      details: [
        `Deliveries: ${sellerPendingFulfillmentOrders.filter((order) => getSellerFulfillmentMode(order) === "delivery").length}`,
        `Pickups: ${sellerPendingFulfillmentOrders.filter((order) => getSellerFulfillmentMode(order) === "pickup").length}`,
      ],
      icon: Truck,
    },
    {
      key: "completed_fulfillment",
      label: "Completed Fulfillment",
      value: sellerCompletedFulfillmentOrders.length,
      details: [
        `Deliveries: ${sellerCompletedFulfillmentOrders.filter((order) => getSellerFulfillmentMode(order) === "delivery").length}`,
        `Pickups: ${sellerCompletedFulfillmentOrders.filter((order) => getSellerFulfillmentMode(order) === "pickup").length}`,
      ],
      icon: CheckCircle2,
    },
    {
      key: "action_required",
      label: "Orders Requiring Action",
      value: sellerActionRequiredOrders.length,
      icon: Clock3,
    },
    {
      key: "today",
      label: "Today",
      value: sellerVisibleOrders.filter(isTodayOrder).length,
      icon: CalendarDays,
    },
    {
      key: "revenue",
      label: "Gross Sales",
      // Gross product revenue (subtotal - couponDiscount) from analytics API.
      // Excludes delivery and processing fees. Net payout = this minus the platform service fee.
      value: formatPrice(Number(analytics?.totalRevenue ?? analytics?.sellerSettlementTotal ?? 0)),
      icon: DollarSign,
    },
  ];

  const filteredOrders = referencedOrder
    ? [referencedOrder]
    : hasReferencedOrderRequest
      ? []
      : sellerVisibleOrders.filter((order) => {
          const matchesSearch = (order.orderNumber || "").toLowerCase().includes(searchQuery.toLowerCase());
          const matchesFlow = (() => {
            if (orderContext !== "seller" || orderFlowFilter === "all") {
              return true;
            }
            if (orderFlowFilter === "pending_fulfillment") {
              return isPendingFulfillmentSellerOrder(order);
            }
            if (orderFlowFilter === "pickup") {
              return isPendingFulfillmentSellerOrder(order) && getSellerFulfillmentMode(order) === "pickup";
            }
            if (orderFlowFilter === "delivery") {
              return isPendingFulfillmentSellerOrder(order) && getSellerFulfillmentMode(order) === "delivery";
            }
            return getSellerOrderFlowFilterValue(order) === orderFlowFilter;
          })();
          return matchesSearch && matchesFlow;
        });
  const orderExportRows = filteredOrders.map((order) => ({
    order_number: displayOrderNumber(order),
    order_id: order.id,
    created_at: order.createdAt,
    status: order.status,
    payment_status: order.paymentStatus,
    delivery_method: order.deliveryMethod || "",
    subtotal: Number(order.subtotal || 0),
    coupon_discount: Number(order.couponDiscount || 0),
    delivery_fee: Number(order.deliveryFee || 0),
    processing_fee: Number(order.processingFee || 0),
    total: Number(order.total || 0),
    payment_reference: order.paymentReference || "",
  }));

  const focusedOrderId = referencedOrder?.id ?? null;
  const isOrderDetailsMode = Boolean(orderIdFromPath);
  // (was named goBack and called itself, so Back crashed the page)
  const goBackToList = () => {
    if (canGoBackInApp()) {
      goBack();
      return;
    }
    navigate(orderContext === "buyer" ? "/seller/personal-orders" : "/seller/orders");
  };
  const handleOrderContextChange = (value: OrderContext) => {
    setOrderContext(value);
    navigate(value === "buyer" ? "/seller/personal-orders" : "/seller/orders");
  };

  useEffect(() => {
    if (contextFromUrl === "seller" || contextFromUrl === "buyer") {
      setOrderContext(contextFromUrl);
      return;
    }
    setOrderContext(pathOrderContext);
  }, [contextFromUrl, pathOrderContext]);

  useEffect(() => {
    setPackagedItemChecks({});
  }, [orderDetails?.id]);

  useEffect(() => {
    setOrderFlowFilter("all");
  }, [orderContext]);

  useEffect(() => {
    if (!orderNumberFromUrl) return;
    setSearchQuery(orderNumberFromUrl);
  }, [orderNumberFromUrl]);

  useEffect(() => {
    if (!focusedOrderId || isLoading || !highlightedOrderRef.current) return;
    highlightedOrderRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusedOrderId, isLoading, filteredOrders.length]);

  useEffect(() => {
    socketRef.current = connectRealtime();
    const refreshOrders = () => {
      void refetch();
    };

    socketRef.current.on("order_status_updated", refreshOrders);
    if (!isExternalRiderSystemEnabled) {
      socketRef.current.on("order_rider_assigned", refreshOrders);
    }

    return () => {
      socketRef.current?.off("order_status_updated", refreshOrders);
      if (!isExternalRiderSystemEnabled) {
        socketRef.current?.off("order_rider_assigned", refreshOrders);
      }
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [isExternalRiderSystemEnabled, refetch]);

  const getStatusColor = (status: string) => {
    const normalized = showInternalRiderFeatures
      ? status.toLowerCase()
      : normalizeExternalOrderStatus(status);
    switch (normalized) {
      case "pending": return "bg-yellow-500";
      case "processing": return "bg-blue-500";
      case "en_route": return "bg-purple-500";
      case "external_dispatch_arranged": return "bg-cyan-500";
      case "delivered": return "bg-green-500";
      case "completed": return "bg-green-500";
      case "cancelled": return "bg-red-500";
      default: return "bg-gray-500";
    }
  };

  // ── Phone layout (approved design, 5 Dec 2026): same data, rules and actions as desktop ──
  if (isMobile) {
    const p = sellerPalette();
    const phoneBadge = (order: Order): { label: string; tone: BadgeTone } => {
      if (orderContext !== "seller") {
        const st = getDisplayStatus(order);
        return { label: st.charAt(0).toUpperCase() + st.slice(1), tone: "wait" };
      }
      const state = getSellerActionState(order);
      return { label: state.label, tone: state.tone };
    };
    const listPath = orderContext === "buyer" ? "/seller/personal-orders" : "/seller/orders";

    if (isOrderDetailsMode) {
      const o = orderDetails;
      if (isOrderDetailsLoading || !o) {
        return (
          <MobileSellerShell title="Order" back={listPath} testId="m-seller-order">
            {isOrderDetailsLoading ? <Spinner /> : <EmptyState icon={MI.package} title="This order didn't load" text="Go back and open it again." />}
          </MobileSellerShell>
        );
      }
      const st = normalize(o.status);
      const isPaid = normalizePaymentStatus(o.paymentStatus) === "paid";
      const method = normalize(o.deliveryMethod);
      const isExternal = isExternalRiderSystemEnabled && method !== "pickup";
      const canStartPackaging = orderContext === "seller" && isPaid && ["created", "pending", "confirmed"].includes(st);
      // Shop-booked delivery: "Done packing" goes straight to booking, so no separate "Mark ready" tap.
      const canMarkReady = orderContext === "seller" && isPaid && method !== "pickup" && !isExternal && ["processing", "confirmed"].includes(st);
      const canMarkPackaged = orderContext === "seller" && isPaid && (method === "pickup" || isExternal) && ["processing", "confirmed"].includes(st);
      const canStartRiderMatching = orderContext === "seller" && !isExternalRiderSystemEnabled && isPaid && !o.riderId &&
        ["rider", "bus"].includes(method) && ["ready"].includes(st);
      const canBookRider = orderContext === "seller" && isPaid && isExternal && ["packaged", "ready"].includes(st);
      const canMarkOnTheWay = orderContext === "seller" && isPaid && isExternal && st === "external_dispatch_arranged";
      const canMarkDelivered = orderContext === "seller" && isPaid && isExternal && ["picked_up", "in_transit", "en_route", "arrived"].includes(st);
      const busOrder = isVipBusOrder(o);
      const showShopPickupCode = orderContext === "seller" && isPickupMethod(o.deliveryMethod) &&
        !String((o as any).deliveryZoneId || "").trim() && ["packaged", "ready"].includes(st);
      const items = o.items || [];
      const checked = items.reduce((n, _it, i) => n + (packagedItemChecks[`${o.id}-${i}`] ? 1 : 0), 0);
      const allChecked = items.length === 0 || checked === items.length;
      const busy = updateOrderStatusMutation.isPending || startRiderMatchingMutation.isPending || markThirdPartyReadyMutation.isPending || bookDeliveryMutation.isPending;
      const coupon = Math.max(0, Number(o.couponDiscount) || 0);
      const subtotal = Math.max(0, Number(o.subtotal) || 0);
      const deliveryFee = Math.max(0, Number(o.deliveryFee) || 0);
      const processingFee = Math.max(0, Number(o.processingFee) || 0);
      const b = phoneBadge(o);
      const row = (a: string, v: string, bold = false) => (
        <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: bold ? 16 : 15, fontWeight: bold ? 700 : 400 }}>
          <span style={{ color: bold ? p.ink : p.soft }}>{a}</span><span>{v}</span>
        </div>
      );
      const showRider = showInternalRiderFeatures && o.riderInfo &&
        ["assigned", "rider_arrived", "picked_up", "in_transit", "en_route", "delivered", "completed"].includes(st);
      const noAction = !canStartPackaging && !canMarkPackaged && !canMarkReady && !canStartRiderMatching && !showShopPickupCode && !canBookRider && !canMarkOnTheWay && !canMarkDelivered;
      return (
        <MobileSellerShell title="Order details" back={listPath} testId="m-seller-order">
          <div style={{ padding: "0 24px", fontSize: 17, fontWeight: 700, wordBreak: "break-all" }} data-testid="m-order-number">#{displayOrderNumber(o)}</div>
          <div style={{ padding: "4px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 13, color: p.soft }}>{isPaid ? "Paid" : "Not paid"} · {new Date(o.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}</span>
            <StatusBadge tone={b.tone}>{b.label}</StatusBadge>
          </div>

          {items.length > 0 && (
            <>
              <SectionLabel>Items{orderContext === "seller" && canMarkPackaged ? ` · tick each one as you pack it (${checked}/${items.length})` : ""}</SectionLabel>
              <div style={{ padding: "0 24px" }}>
                {items.map((it, i) => {
                  const key = `${o.id}-${i}`;
                  const sel = [it.selectedColor, it.selectedSize].filter(Boolean).join(" · ");
                  // Tick boxes only while packing; no empty boxes when there's nothing to tick.
                  const tickable = orderContext === "seller" && canMarkPackaged;
                  return (
                    <label key={key} style={{ display: "flex", gap: 14, alignItems: "center", padding: "12px 0", borderBottom: i === items.length - 1 ? "none" : `1px solid ${p.line}`, cursor: tickable ? "pointer" : "default" }}>
                      {it.image
                        ? <img src={it.image} alt="" style={{ width: 60, height: 60, borderRadius: 12, objectFit: "cover", flexShrink: 0, background: p.chip }} />
                        : <span style={{ width: 60, height: 60, borderRadius: 12, border: `1px solid ${p.line}`, flexShrink: 0, display: "grid", placeItems: "center", boxSizing: "border-box" }}><Ico d={MI.bag} color={p.faint} /></span>}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{it.productName}</span>
                        <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{sel ? `${sel} · ` : ""}Qty {it.quantity}{it.price ? ` · ${formatPrice(Number(it.price) || 0)}` : ""}</span>
                      </span>
                      {tickable && (
                        <input type="checkbox" aria-label={`Mark ${it.productName} packed`} checked={!!packagedItemChecks[key]}
                          onChange={(e) => setPackagedItemChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                          style={{ width: 22, height: 22, accentColor: MTEAL, flexShrink: 0 }} />
                      )}
                    </label>
                  );
                })}
              </div>
            </>
          )}

          {orderContext === "seller" && o.parcelLabel && PARCEL_LABEL_STATUSES.has(st) && (
            <div style={{ padding: "16px 24px 0" }}><ParcelLabelCard order={o} pickup={isPickupMethod(o.deliveryMethod)} dark={p.dark} /></div>
          )}
          <SectionLabel>Delivery</SectionLabel>
          <div style={{ padding: "0 24px", display: "flex", gap: 16, alignItems: "flex-start" }}>
            <Ico d={isPickupMethod(o.deliveryMethod) ? MI.store : MI.truck} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16 }}>{getDisplayDeliveryMethod(o)}</div>
              {o.deliveryAddress && <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{o.deliveryAddress}</div>}
              {o.pickupStationInfo?.name && (
                <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>
                  {o.pickupStationInfo.name}{o.pickupStationInfo.city ? `, ${o.pickupStationInfo.city}` : ""}
                  {o.pickupStationInfo.pickupAgentPhone && <> · <a href={`tel:${o.pickupStationInfo.pickupAgentPhone}`} style={{ color: MTEAL }}>Call agent</a></>}
                </div>
              )}
              {orderContext === "seller" && <div style={{ fontSize: 13, color: p.soft, marginTop: 6 }}>{getSellerActionState(o).hint}</div>}
            </div>
          </div>

          {showInternalRiderFeatures && st === "searching_rider" && (
            <div style={{ margin: "16px 24px 0", padding: 14, border: `1px solid ${p.line}`, borderRadius: 14, fontSize: 14 }}>
              <b>Finding a rider</b><div style={{ color: p.soft, fontSize: 13, marginTop: 2 }}>This usually takes under 2 minutes.</div>
            </div>
          )}
          {showRider && o.riderInfo && (
            <div style={{ margin: "16px 24px 0", padding: 14, border: `1px solid ${p.line}`, borderRadius: 14, display: "flex", gap: 12, alignItems: "center" }}>
              <Ico d={MI.truck} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{o.riderInfo.name || "Rider"}</div>
                <div style={{ fontSize: 13, color: p.soft }}>{[o.riderInfo.vehicleType, o.riderInfo.vehiclePlateNumber].filter(Boolean).join(" · ")}</div>
              </div>
              {o.riderInfo.phone && <a href={`tel:${o.riderInfo.phone}`} aria-label="Call rider" style={{ color: MTEAL }}><Ico d={MI.phone} color={MTEAL} /></a>}
            </div>
          )}

          <SectionLabel>Summary</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {row("Items", formatPrice(subtotal))}
            {coupon > 0 && row("Coupon", `−${formatPrice(coupon)}`)}
            {row("Delivery", deliveryFee > 0 ? formatPrice(deliveryFee) : "Free")}
            {processingFee > 0 && row("Paystack (charges)", formatPrice(processingFee))}
            <div style={{ borderTop: `1px solid ${p.line}`, marginTop: 6, paddingTop: 6 }}>{row("Total", formatPrice(Number(o.total) || 0), true)}</div>
          </div>

          {orderContext === "seller" && (
            <div style={{ padding: "24px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
              {canStartPackaging && (
                <PrimaryButton testId="m-order-start" disabled={busy}
                  onClick={() => updateOrderStatusMutation.mutate({ orderId: o.id, status: "processing", reason: "seller_packaging_started" })}>
                  Start packing
                </PrimaryButton>
              )}
              {canMarkPackaged && isExternal && (
                <PrimaryButton testId="m-order-packed-ready" disabled={busy || !allChecked} onClick={() => markThirdPartyReadyMutation.mutate(o.id)}>
                  {markThirdPartyReadyMutation.isPending ? "Saving…" : "Done packing"}
                </PrimaryButton>
              )}
              {canMarkPackaged && !isExternal && (
                <PrimaryButton testId="m-order-packed" disabled={busy || !allChecked}
                  onClick={() => updateOrderStatusMutation.mutate({ orderId: o.id, status: "packaged", reason: "seller_packaged_for_pickup" })}>
                  Done packing
                </PrimaryButton>
              )}
              {canMarkReady && (
                <PrimaryButton testId="m-order-ready" disabled={busy}
                  onClick={() => updateOrderStatusMutation.mutate({ orderId: o.id, status: "ready", reason: isExternal ? "seller_marked_ready_for_external_delivery" : "seller_marked_ready_for_dispatch" })}>
                  Done packing
                </PrimaryButton>
              )}
              {canBookRider && (
                <PrimaryButton testId="m-order-booked-rider" disabled={busy}
                  onClick={() => bookDeliveryMutation.mutate({ order: o, bus: busOrder })}>
                  {busOrder ? "I've booked the bus" : "I've booked a rider"}
                </PrimaryButton>
              )}
              {canMarkOnTheWay && (
                <PrimaryButton testId="m-order-rider-picked-up" disabled={busy}
                  onClick={() => updateOrderStatusMutation.mutate({ orderId: o.id, status: "en_route", reason: busOrder ? "seller_vip_bus_left" : "seller_external_rider_picked_up" })}>
                  {busOrder ? "Parcel is on the bus" : "Rider has the parcel"}
                </PrimaryButton>
              )}
              {canMarkDelivered && (
                <div data-testid="m-order-waiting-buyer" style={{ fontSize: 13.5, color: p.soft, textAlign: "center", lineHeight: 1.45 }}>
                  Waiting for the buyer to confirm they got it. If they don't, it completes by itself after 5 days.
                </div>
              )}
              {canStartRiderMatching && (
                <PrimaryButton testId="m-order-rider" disabled={busy} onClick={() => startRiderMatchingMutation.mutate(o.id)}>Find a rider</PrimaryButton>
              )}
              {(canMarkPackaged && !allChecked) && <div style={{ fontSize: 13, color: p.soft, textAlign: "center" }}>Tick every item above first.</div>}
              {showShopPickupCode && (
                <div style={{ border: `1px solid ${p.line}`, borderRadius: 16, padding: 14 }}>
                  <PickupVerificationScanner orderId={o.id} orderNumber={o.orderNumber}
                    title="Buyer collecting at your shop?"
                    description="Scan the buyer's QR code or type their 6-digit pickup code. This completes the order." />
                </div>
              )}
              {noAction && <div style={{ fontSize: 14, color: p.soft, textAlign: "center" }}>Nothing to do on this order right now.</div>}
            </div>
          )}
        </MobileSellerShell>
      );
    }

    const pillItems = sellerOrderFlowTabs.map((t) => ({
      value: t.value,
      count: t.count,
      label: ({ all: "All", action_required: "Need action", pending_fulfillment: "In progress", pickup: "Pickup", delivery: "Delivery", completed: "Completed", cancelled: "Cancelled" } as Record<string, string>)[t.value] || t.label,
    }));
    const stat = (v: string | number, l: string) => (
      <div style={{ padding: 12, border: `1px solid ${p.line}`, borderRadius: 14, minWidth: 0 }}>
        <div style={{ fontSize: String(v).length > 8 ? 14 : 18, lineHeight: "22px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v}</div>
        <div style={{ fontSize: 12, color: p.soft, marginTop: 2 }}>{l}</div>
      </div>
    );
    return (
      <MobileSellerShell
        title={orderContext === "buyer" ? "My personal orders" : "Orders"}
        right={
          <DataExportButtons
            title={orderContext === "seller" ? "Seller orders" : "Personal orders"}
            fileName={`${orderContext}-orders`}
            reportType={orderContext === "seller" ? "seller_orders" : "buyer_orders"}
            columns={[
              { key: "order_number", label: "Order" }, { key: "order_id", label: "Order ID" },
              { key: "created_at", label: "Created" }, { key: "status", label: "Status" },
              { key: "payment_status", label: "Payment status" }, { key: "delivery_method", label: "Delivery method" },
              { key: "subtotal", label: "Subtotal", alignRight: true }, { key: "coupon_discount", label: "Discount", alignRight: true },
              { key: "delivery_fee", label: "Delivery fee", alignRight: true }, { key: "processing_fee", label: "Processing fee", alignRight: true },
              { key: "total", label: "Total", alignRight: true }, { key: "payment_reference", label: "Payment reference" },
            ]}
            rows={orderExportRows}
            disabled={isLoading}
            compact
          />
        }
        testId="m-seller-orders"
      >
        {orderContext === "seller" && (
          <div style={{ display: "grid", gridTemplateColumns: "0.8fr 0.8fr 1.4fr", gap: 8, padding: "6px 24px 0" }}>
            {stat(sellerActionRequiredOrders.length, "Need action")}
            {stat(sellerVisibleOrders.filter(isTodayOrder).length, "Today")}
            {stat(formatPrice(Number(analytics?.totalRevenue ?? analytics?.sellerSettlementTotal ?? 0)), "Sales")}
          </div>
        )}
        <label style={{ margin: "12px 24px 0", height: 44, borderRadius: 22, background: p.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
          <Ico d={MI.search} size={18} color={p.faint} />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by order number" inputMode="search" data-testid="m-orders-search"
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 16, color: p.ink, fontFamily: "inherit" }} />
        </label>
        {orderContext === "seller" && <Pills items={pillItems} value={orderFlowFilter} onChange={(v) => setOrderFlowFilter(v)} />}
        {isLoading ? <Spinner /> : filteredOrders.length === 0 ? (
          <EmptyState icon={MI.package} title={searchQuery ? "No orders match your search" : "No orders here yet"}
            text={orderContext === "buyer" ? "Orders you place as a shopper show here." : "Paid orders for your shop show here."} />
        ) : (
          <div style={{ padding: "4px 24px 0" }}>
            {filteredOrders.map((o, i) => {
              const b = phoneBadge(o);
              const img = o.items?.[0]?.image;
              return (
                <button key={o.id} type="button" data-testid={`m-order-${o.id}`}
                  onClick={() => navigate(`${listPath}/${encodeURIComponent(o.id)}`)}
                  style={{ width: "100%", display: "flex", gap: 14, padding: "14px 0", border: "none", borderBottom: i === filteredOrders.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", textAlign: "left", color: p.ink, cursor: "pointer", fontFamily: "inherit" }}>
                  {img
                    ? <img src={img} alt="" style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
                    : <span style={{ width: 52, height: 52, borderRadius: 12, border: `1px solid ${p.line}`, flexShrink: 0, display: "grid", placeItems: "center", boxSizing: "border-box" }}><Ico d={isPickupMethod(o.deliveryMethod) ? MI.store : MI.package} color={p.faint} /></span>}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#{displayOrderNumber(o)}</span>
                    <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{getDisplayDeliveryMethod(o)} · {shortWhen(o.createdAt)}</span>
                    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                      <StatusBadge tone={b.tone}>{b.label}</StatusBadge>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{formatPrice(Number(o.total) || 0)}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role="seller">
      <div className="p-6">
        <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold" data-testid="text-page-title">
              {isOrderDetailsMode ? "Order Details" : "Orders"}
            </h1>
            <p className="text-muted-foreground">
              {isOrderDetailsMode
                ? "Review the selected seller order and take the required action."
                : orderContext === "seller" 
                ? "Manage orders from your customers" 
                : "View your personal shopping orders"}
            </p>
          </div>

          {isOrderDetailsMode ? (
            <Button variant="outline" onClick={goBackToList}>
              <Store className="h-4 w-4 mr-2" />
              Back to Orders
            </Button>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-3">
            <Tabs value={orderContext} onValueChange={(value) => handleOrderContextChange(value as OrderContext)}>
              <TabsList data-testid="tabs-order-context">
                <TabsTrigger value="seller" data-testid="tab-business-orders">
                  <Store className="h-4 w-4 mr-2" />
                  Business Orders
                </TabsTrigger>
                <TabsTrigger value="buyer" data-testid="tab-personal-orders">
                  <ShoppingBag className="h-4 w-4 mr-2" />
                  Personal Orders
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <DataExportButtons
              title={orderContext === "seller" ? "Seller orders" : "Personal orders"}
              fileName={`${orderContext}-orders`}
              reportType={orderContext === "seller" ? "seller_orders" : "buyer_orders"}
              columns={[
                { key: "order_number", label: "Order" }, { key: "order_id", label: "Order ID" },
                { key: "created_at", label: "Created" }, { key: "status", label: "Status" },
                { key: "payment_status", label: "Payment status" }, { key: "delivery_method", label: "Delivery method" },
                { key: "subtotal", label: "Subtotal", alignRight: true }, { key: "coupon_discount", label: "Discount", alignRight: true },
                { key: "delivery_fee", label: "Delivery fee", alignRight: true }, { key: "processing_fee", label: "Processing fee", alignRight: true },
                { key: "total", label: "Total", alignRight: true }, { key: "payment_reference", label: "Payment reference" },
              ]}
              rows={orderExportRows}
              disabled={isLoading}
            />
            </div>
          )}
        </div>

        {!isOrderDetailsMode && (
        <>
        {orderContext === "seller" && (
          <>
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
              {sellerSummaryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Card key={card.key} className="border-border/70 bg-card p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm text-muted-foreground">{card.label}</p>
                        <p className="mt-2 text-3xl font-semibold tracking-tight">
                          {typeof card.value === "number" ? card.value.toString() : card.value}
                        </p>
                        {"details" in card && Array.isArray(card.details) && card.details.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                            {card.details.map((detail) => (
                              <span key={detail}>{detail}</span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="rounded-full border border-border/70 p-2 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search orders by number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search"
            />
          </div>
        </div>
        </>
        )}

        {!isOrderDetailsMode && orderContext === "seller" && (
          <div className="mb-6">
            <Tabs value={orderFlowFilter} onValueChange={(value) => setOrderFlowFilter(value as SellerOrderFlowFilter)}>
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-3 rounded-none bg-transparent p-0">
                {sellerOrderFlowTabs.map((tab) => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="min-h-[42px] rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    {tab.label} ({tab.count})
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}

        {isOrderDetailsMode ? (
          isOrderDetailsLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : orderDetails ? (
            (() => {
              const detailStatus = normalize(orderDetails.status);
              const detailPaymentStatus = normalizePaymentStatus(orderDetails.paymentStatus);
              const detailIsPaid = detailPaymentStatus === "paid";
              const detailDeliveryMethod = normalize(orderDetails.deliveryMethod);
              const detailHasRiderAssigned = Boolean(orderDetails.riderId);
              const detailIsExternalDelivery = isExternalRiderSystemEnabled && detailDeliveryMethod !== "pickup";
              // Both Third-Party and VIP Bus use the combined one-tap flow
              const detailIsThirdParty = detailIsExternalDelivery;
              const detailCanStartPackaging =
                orderContext === "seller" &&
                detailIsPaid &&
                ["created", "pending", "confirmed"].includes(detailStatus);
              // Shop-booked delivery skips "Mark ready": Done packing → book the bus / rider.
              const detailCanMarkReady =
                orderContext === "seller" &&
                detailIsPaid &&
                detailDeliveryMethod !== "pickup" &&
                !detailIsExternalDelivery &&
                ["processing", "confirmed"].includes(detailStatus);
              const detailCanMarkPackaged =
                orderContext === "seller" &&
                detailIsPaid &&
                (detailDeliveryMethod === "pickup" || detailIsExternalDelivery) &&
                ["processing", "confirmed"].includes(detailStatus);
              // The shop books the Yango/Bolt rider itself (owner, 6 Dec 2026). VIP bus stays with the admin bus flow.
              const detailCanBookRider = orderContext === "seller" && detailIsPaid && detailIsExternalDelivery && ["packaged", "ready"].includes(detailStatus);
              const detailCanMarkDelivered = orderContext === "seller" && detailIsPaid && detailIsExternalDelivery && ["picked_up", "in_transit", "en_route", "arrived"].includes(detailStatus);
              const detailCanMarkOnTheWay = orderContext === "seller" && detailIsPaid && detailIsExternalDelivery && detailStatus === "external_dispatch_arranged";
              const detailBus = isVipBusOrder(orderDetails);
              const detailCanStartRiderMatching =
                orderContext === "seller" &&
                !isExternalRiderSystemEnabled &&
                detailIsPaid &&
                !detailHasRiderAssigned &&
                ["rider", "bus"].includes(detailDeliveryMethod) &&
                ["ready"].includes(detailStatus);
              const detailItems = orderDetails.items || [];
              const checkedItemsCount = detailItems.reduce((count, _item, index) => {
                return count + (packagedItemChecks[`${orderDetails.id}-${index}`] ? 1 : 0);
              }, 0);
              const allItemsChecked = detailItems.length === 0 || checkedItemsCount === detailItems.length;
              const couponDiscount = Math.max(0, Number(orderDetails.couponDiscount) || 0);
              const subtotal = Math.max(0, Number(orderDetails.subtotal) || 0);
              const deliveryFee = Math.max(0, Number(orderDetails.deliveryFee) || 0);
              const processingFee = Math.max(0, Number(orderDetails.processingFee) || 0);
              const subtotalAfterDiscount = Math.max(0, subtotal - couponDiscount);

              return (
            <Card className="p-6 space-y-6" data-testid={`card-order-detail-${orderDetails.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Order Number</p>
                  <h2 className="text-2xl font-bold">#{displayOrderNumber(orderDetails)}</h2>
                  <p className="text-sm text-muted-foreground">
                    {new Date(orderDetails.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Total</p>
                  <p className="text-2xl font-bold text-primary">
                    {formatPrice(Number(orderDetails.total) || 0)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={`border-transparent bg-transparent text-xs ${normalizePaymentStatus(orderDetails.paymentStatus) === "paid" ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}
                >
                  {normalizePaymentStatus(orderDetails.paymentStatus) === "paid" ? "Paid" : "Not paid"}
                </Badge>
                <Badge variant="outline" className={`border-transparent bg-transparent text-xs ${getSellerActionState(orderDetails).className}`}>
                  {getSellerActionState(orderDetails).label}
                </Badge>
              </div>

              {!!orderDetails.items?.length && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-semibold">Ordered Items</h3>
                    <p className="text-sm text-muted-foreground">
                      Check each item and its options before you pack.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {orderDetails.items.map((item, index) => (
                      <div
                        key={`${orderDetails.id}-${item.productId}-${index}`}
                        className="rounded-lg border border-border/70 bg-muted/20 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start gap-3">
                              {orderContext === "seller" && detailCanMarkPackaged && (
                                <Checkbox
                                  checked={!!packagedItemChecks[`${orderDetails.id}-${index}`]}
                                  onCheckedChange={(checked) => {
                                    setPackagedItemChecks((prev) => ({
                                      ...prev,
                                      [`${orderDetails.id}-${index}`]: checked === true,
                                    }));
                                  }}
                                  aria-label={`Mark ${item.productName} packaged`}
                                  className="mt-1"
                                />
                              )}
                              {item.image && (
                                <img
                                  src={item.image}
                                  alt={item.productName}
                                  className="h-14 w-14 rounded-md object-cover shrink-0 border border-border/40"
                                />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="font-semibold">{item.productName}</p>
                                {!!formatItemSelection(item) && (
                                  <p className="text-sm text-muted-foreground">{formatItemSelection(item)}</p>
                                )}
                                {item.price && (
                                  <p className="text-sm text-muted-foreground">
                                    Unit price: {formatPrice(Number(item.price) || 0)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">Quantity</p>
                            <p className="font-semibold">{item.quantity}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {orderContext === "seller" && detailItems.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/10 px-4 py-3">
                      <p className="text-sm text-muted-foreground">
                        Packed items: <span className="font-medium text-foreground">{checkedItemsCount}/{detailItems.length}</span>
                      </p>
                      {!allItemsChecked && (
                        <p className="text-sm text-muted-foreground">
                          Tick each item once it has been packaged.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1 rounded-lg border border-border/70 p-4">
                  {orderContext === "seller" && (
                    <div className="mb-3"><ParcelLabelCard order={orderDetails} pickup={isPickupMethod(orderDetails.deliveryMethod)} /></div>
                  )}
                  <p className="text-sm font-medium text-muted-foreground">Delivery Method</p>
                  <p className="font-semibold">{getDisplayDeliveryMethod(orderDetails)}</p>
                  {orderDetails.deliveryAddress && (
                    <p className="text-sm text-muted-foreground">
                      Address: {orderDetails.deliveryAddress}
                    </p>
                  )}
                  {orderDetails.pickupStationInfo?.name && (
                    <div className="mt-1 space-y-0.5">
                      <p className="text-sm text-muted-foreground">
                        Pickup station: <span className="font-medium text-foreground">{orderDetails.pickupStationInfo.name}</span>
                        {orderDetails.pickupStationInfo.city ? `, ${orderDetails.pickupStationInfo.city}` : ""}
                      </p>
                      {orderDetails.pickupStationInfo.pickupAgentName && (
                        <p className="text-sm text-muted-foreground">
                          Pickup agent: <span className="font-medium text-foreground">{orderDetails.pickupStationInfo.pickupAgentName}</span>
                        </p>
                      )}
                      {orderDetails.pickupStationInfo.pickupAgentPhone && (
                        <p className="text-sm text-muted-foreground">
                          Agent contact: <a href={`tel:${orderDetails.pickupStationInfo.pickupAgentPhone}`} className="font-medium text-primary underline-offset-2 hover:underline">{orderDetails.pickupStationInfo.pickupAgentPhone}</a>
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-2 rounded-lg border border-border/70 p-4">
                  <p className="text-sm font-medium text-muted-foreground">Seller Responsibility</p>
                  <p className="font-medium">{getSellerActionState(orderDetails).label}</p>
                  <p className="text-sm text-muted-foreground">{getSellerActionState(orderDetails).hint}</p>
                  {orderDetails.seller?.storeName && (
                    <p className="text-sm text-muted-foreground">
                      Responsible store: <span className="font-medium text-foreground">{orderDetails.seller.storeName}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Searching for rider — neutral animation while platform finds a rider */}
              {showInternalRiderFeatures && detailStatus === "searching_rider" && (
                <div className="rounded-lg border border-border/70 p-4 flex items-center gap-4">
                  <div className="relative shrink-0">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <Package className="h-5 w-5 text-primary" />
                    </div>
                    <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-amber-400 animate-pulse" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-semibold">Searching for Logistics Partner</p>
                    <p className="text-xs text-muted-foreground">We are finding the best available rider for this order. This usually takes under 2 minutes.</p>
                  </div>
                </div>
              )}

              {/* Rider identity — shown only in internal rider mode when rider is assigned */}
              {showInternalRiderFeatures && orderDetails.riderInfo && [
                "assigned", "rider_arrived", "picked_up", "in_transit", "en_route", "delivered", "completed",
              ].includes(detailStatus) && (
                <div className="rounded-lg border border-border/70 p-4 space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">Assigned Rider</p>
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                      {(orderDetails.riderInfo.name || "R").charAt(0).toUpperCase()}
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-sm">{orderDetails.riderInfo.name || "Rider"}</p>
                      {orderDetails.riderInfo.phone && (
                        <a
                          href={`tel:${orderDetails.riderInfo.phone}`}
                          className="text-xs text-primary underline-offset-2 hover:underline"
                        >
                          {orderDetails.riderInfo.phone}
                        </a>
                      )}
                    </div>
                  </div>
                  {(orderDetails.riderInfo.vehicleType || orderDetails.riderInfo.vehiclePlateNumber) && (
                    <p className="text-xs text-muted-foreground">
                      {[orderDetails.riderInfo.vehicleType, orderDetails.riderInfo.vehiclePlateNumber].filter(Boolean).join(" • ")}
                    </p>
                  )}
                  {orderDetails.riderInfo.rating != null && Number(orderDetails.riderInfo.rating) > 0 && (
                    <p className="text-xs text-muted-foreground">Rating: {Number(orderDetails.riderInfo.rating).toFixed(1)} / 5</p>
                  )}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-border/70 p-4">
                  <p className="text-sm font-medium text-muted-foreground">Order Summary</p>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Merchandise subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Coupon discount</span>
                    <span className={couponDiscount > 0 ? "text-primary" : ""}>
                      {couponDiscount > 0 ? `-${formatPrice(couponDiscount)}` : formatPrice(0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal after discount</span>
                    <span>{formatPrice(subtotalAfterDiscount)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Delivery Fee</span>
                    <span>{formatPrice(deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Paystack (charges)</span>
                    <span>{formatPrice(processingFee)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2 font-semibold">
                    <span>Total</span>
                    <span className="text-primary">{formatPrice(Number(orderDetails.total) || 0)}</span>
                  </div>
                </div>
                <div className="space-y-3 rounded-lg border border-border/70 p-4">
                  <p className="text-sm font-medium text-muted-foreground">Order Actions</p>
                  {orderContext === "seller" ? (
                    <div className="grid gap-2">
                      {detailCanStartPackaging && (
                        <Button
                          className="w-full"
                          disabled={updateOrderStatusMutation.isPending || startRiderMatchingMutation.isPending}
                          onClick={() =>
                            updateOrderStatusMutation.mutate({
                              orderId: orderDetails.id,
                              status: "processing",
                              reason: "seller_packaging_started",
                            })
                          }
                        >
                          Start packing
                        </Button>
                      )}
                      {/* External delivery (Third-Party & VIP Bus): single combined button */}
                      {detailCanMarkPackaged && detailIsThirdParty && (
                        <Button
                          className="w-full"
                          disabled={
                            markThirdPartyReadyMutation.isPending ||
                            updateOrderStatusMutation.isPending ||
                            startRiderMatchingMutation.isPending ||
                            !allItemsChecked
                          }
                          onClick={() => markThirdPartyReadyMutation.mutate(orderDetails.id)}
                        >
                          {markThirdPartyReadyMutation.isPending ? (
                            <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Updating…</>
                          ) : (
                            <><Package className="h-4 w-4 mr-2" />Done packing</>
                          )}
                        </Button>
                      )}
                      {/* Non-third-party external / pickup: keep the two separate steps */}
                      {detailCanMarkPackaged && !detailIsThirdParty && (
                        <Button
                          variant="secondary"
                          className="w-full"
                          disabled={
                            updateOrderStatusMutation.isPending ||
                            startRiderMatchingMutation.isPending ||
                            !allItemsChecked
                          }
                          onClick={() =>
                            updateOrderStatusMutation.mutate({
                              orderId: orderDetails.id,
                              status: "packaged",
                              reason: detailIsExternalDelivery
                                ? "seller_packaged_for_external_delivery"
                                : "seller_packaged_for_pickup",
                            })
                          }
                        >
                          Done packing
                        </Button>
                      )}
                      {detailCanMarkReady && (
                        <Button
                          variant="secondary"
                          className="w-full"
                          disabled={updateOrderStatusMutation.isPending || startRiderMatchingMutation.isPending}
                          onClick={() =>
                            updateOrderStatusMutation.mutate({
                              orderId: orderDetails.id,
                              status: "ready",
                              reason: detailIsExternalDelivery
                                ? "seller_marked_ready_for_external_delivery"
                                : "seller_marked_ready_for_dispatch",
                            })
                          }
                        >
                          Done packing
                        </Button>
                      )}
                      {orderDetails && isPickupMethod(orderDetails.deliveryMethod) &&
                        !String((orderDetails as any).deliveryZoneId || "").trim() &&
                        ["packaged", "ready"].includes(normalize(orderDetails.status)) && (
                          <div className="rounded-xl border p-4">
                            <PickupVerificationScanner
                              orderId={orderDetails.id}
                              orderNumber={orderDetails.orderNumber}
                              title="Buyer collecting at your shop?"
                              description="Scan the buyer's QR code on their Track order page, or type their 6-digit pickup code. This completes the order."
                            />
                          </div>
                        )}
                      {detailCanBookRider && (
                        <Button className="w-full" disabled={updateOrderStatusMutation.isPending || bookDeliveryMutation.isPending} data-testid="button-booked-rider"
                          onClick={() => bookDeliveryMutation.mutate({ order: orderDetails, bus: detailBus })}>
                          {detailBus ? "I've booked the bus" : "I've booked a rider"}
                        </Button>
                      )}
                      {detailCanMarkOnTheWay && (
                        <Button className="w-full" disabled={updateOrderStatusMutation.isPending} data-testid="button-rider-picked-up"
                          onClick={() => updateOrderStatusMutation.mutate({ orderId: orderDetails.id, status: "en_route", reason: detailBus ? "seller_vip_bus_left" : "seller_external_rider_picked_up" })}>
                          {detailBus ? "Parcel is on the bus" : "Rider has the parcel"}
                        </Button>
                      )}
                      {detailCanMarkDelivered && (
                        <p className="text-sm text-muted-foreground text-center" data-testid="text-waiting-buyer">
                          Waiting for the buyer to confirm they got it. If they don't, it completes by itself after 5 days.
                        </p>
                      )}
                      {detailCanStartRiderMatching && (
                        <Button
                          className="w-full"
                          disabled={updateOrderStatusMutation.isPending || startRiderMatchingMutation.isPending}
                          onClick={() => startRiderMatchingMutation.mutate(orderDetails.id)}
                        >
                          Find a rider
                        </Button>
                      )}
                      {!detailCanStartPackaging &&
                        !detailCanMarkPackaged &&
                        !detailCanMarkReady &&
                        !detailCanBookRider &&
                        !detailCanMarkOnTheWay &&
                        !detailCanMarkDelivered &&
                        !detailCanStartRiderMatching &&
                        !markThirdPartyReadyMutation.isPending && (
                          <p className="text-sm text-muted-foreground">
                            Nothing to do on this order right now.
                          </p>
                        )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Review the order details and status from this page.
                    </p>
                  )}
                </div>
              </div>
            </Card>
              );
            })()
          ) : (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground">Failed to load full order details.</p>
            </Card>
          )
        ) : isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <Card className="p-12">
            <div className="text-center">
              {orderContext === "seller" ? (
                <Store className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              ) : (
                <ShoppingBag className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              )}
              <h3 className="text-lg font-semibold mb-2">No orders found</h3>
              <p className="text-muted-foreground">
                {hasReferencedOrderRequest
                  ? "The referenced seller order could not be resolved yet."
                  : searchQuery 
                  ? "No orders match your search" 
                  : orderContext === "seller"
                    ? "You have no paid seller orders in this flow yet"
                    : "You haven't placed any orders as a customer yet"}
              </p>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOrders.map((order) => {
              const paymentStatusLabel = normalizePaymentStatus(order.paymentStatus);
              const sellerState = getSellerActionState(order);
              const isUnpaid = paymentStatusLabel === "pending" || paymentStatusLabel === "failed";
              return (
              <Card
                key={order.id}
                ref={order.id === focusedOrderId ? highlightedOrderRef : null}
                className={`p-4 flex flex-col ${order.id === focusedOrderId ? "ring-2 ring-primary/70" : ""}`}
                data-testid={`card-order-${order.id}`}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="flex-1">
                    <p className="font-bold text-sm">#{displayOrderNumber(order)}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  {order.id === focusedOrderId && (
                    <Badge variant="outline" className="text-[10px]">
                      Referenced
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <Badge variant="outline" className={`border-transparent bg-transparent text-xs ${paymentStatusLabel === "paid" ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
                    {paymentStatusLabel === "paid" ? "Paid" : "Not paid"}
                  </Badge>
                  <Badge variant="outline" className={`border-transparent bg-transparent text-xs ${sellerState.className}`}>
                    {sellerState.label}
                  </Badge>
                </div>
                <div className="flex-1 mb-3 space-y-2">
                  <p className="text-lg font-bold">{formatPrice(Number(order.total) || 0)}</p>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Method</span>
                      <span className="font-medium">{getDisplayDeliveryMethod(order)}</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{sellerState.hint}</p>
                  {isUnpaid && orderContext === "buyer" && (
                    <p className="text-xs text-destructive font-medium">Payment required</p>
                  )}
                </div>
                {(() => {
                  const s = normalize(order.status);
                  const trackStatuses = new Set([
                    "processing",
                    "ready",
                    "external_dispatch_arranged",
                    "searching_rider",
                    "assigned",
                    "rider_arrived",
                    "picked_up",
                    "in_transit",
                    "en_route",
                    "arrived",
                  ]);
                  const canResumePayment =
                    ["pending", "created", "unpaid"].includes(s) &&
                    ["pending", "failed", "processing"].includes(paymentStatusLabel);
                  const isPaid = paymentStatusLabel === "paid";
                  const deliveryMethod = normalize(order.deliveryMethod);
                  const hasRiderAssigned = Boolean(order.riderId);
                  const canStartPackaging =
                    orderContext === "seller" &&
                    isPaid &&
                    ["created", "pending", "confirmed"].includes(s);
                  const isExternalDelivery = isExternalRiderSystemEnabled && deliveryMethod !== "pickup";
                  const canMarkReady =
                    orderContext === "seller" &&
                    isPaid &&
                    deliveryMethod !== "pickup" &&
                    (isExternalDelivery
                      ? ["packaged"].includes(s)
                      : ["processing", "confirmed"].includes(s));
                  const canMarkPackaged =
                    orderContext === "seller" &&
                    isPaid &&
                    (deliveryMethod === "pickup" || isExternalDelivery) &&
                    ["processing", "confirmed"].includes(s);
                  const canStartRiderMatching =
                    orderContext === "seller" &&
                    !isExternalRiderSystemEnabled &&
                    isPaid &&
                    !hasRiderAssigned &&
                    ["rider", "bus"].includes(deliveryMethod) &&
                    ["ready"].includes(s);
                  const hasSellerActionButtons =
                    canStartPackaging || canMarkPackaged || canMarkReady || canStartRiderMatching;

                  if (orderContext === "buyer") {
                    if (canResumePayment) {
                      return (
                        <Button
                          variant="default"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => navigate(`/payment/${order.id}`)}
                        >
                          Continue Payment
                        </Button>
                      );
                    }
                    if (paymentStatusLabel === "paid") {
                      return (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => navigate(`/track/${encodeURIComponent(order.id)}`)}
                        >
                          <Package className="h-3 w-3 mr-2" />
                          Track Order
                        </Button>
                      );
                    }
                    if (paymentStatusLabel === "processing" || trackStatuses.has(s)) {
                      return (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => navigate(`/track/${encodeURIComponent(order.id)}`)}
                        >
                          <Package className="h-3 w-3 mr-2" />
                          Track Order
                        </Button>
                      );
                    }

                    return (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs"
                        onClick={() => navigate(`/track/${encodeURIComponent(order.id)}`)}
                      >
                        <Package className="h-3 w-3 mr-2" />
                        Track Order
                      </Button>
                    );
                  }

                  return (
                    <div className="space-y-2">
                      {hasSellerActionButtons && (
                        <div className="grid grid-cols-1 gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full text-xs"
                            onClick={() => navigate(`/seller/orders/${encodeURIComponent(order.id)}?context=${orderContext}`)}
                            data-testid={`button-view-details-${order.id}`}
                          >
                            <Eye className="h-3 w-3 mr-2" />
                            View Details
                          </Button>
                        </div>
                      )}
                      {!hasSellerActionButtons && trackStatuses.has(s) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => navigate(`/seller/orders/${encodeURIComponent(order.id)}?context=${orderContext}`)}
                          data-testid={`button-track-${order.id}`}
                        >
                          <Package className="h-3 w-3 mr-2" />
                          View Details
                        </Button>
                      ) : !hasSellerActionButtons ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => navigate(`/seller/orders/${encodeURIComponent(order.id)}?context=${orderContext}`)}
                          data-testid={`button-view-${order.id}`}
                        >
                          <Eye className="h-3 w-3 mr-2" />
                          View Details
                        </Button>
                      ) : null}
                    </div>
                  );
                })()}
              </Card>
            )})}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
