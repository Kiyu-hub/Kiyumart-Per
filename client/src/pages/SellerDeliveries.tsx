import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, StatusBadge, EmptyState, Spinner, Ico, MI, sellerPalette, type BadgeTone } from "@/components/mobile/MobileSellerShell";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Truck, MapPin, Package } from "lucide-react";

interface Delivery {
  id: string;
  orderNumber: string;
  status: string;
  riderId?: string;
  riderName?: string;
  deliveryAddress: string;
  estimatedTime?: string;
  createdAt: string;
  deliveryMethod?: string;
  riderVehicle?: string;
}

export default function SellerDeliveries() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { isMobile } = useMobileDevice();
  const [phoneTab, setPhoneTab] = useState<"way" | "done">("way");

  const { data: deliveries = [], isLoading } = useQuery<Delivery[]>({
    queryKey: ["/api/orders", "seller-deliveries", user?.id],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/orders?context=seller");
      const orders = await res.json();
      if (!Array.isArray(orders)) return [];

      return orders.map((order: any) => ({
        id: order.id,
        orderNumber: order.orderNumber || order.id,
        status: order.status || "pending",
        riderId: order.riderId || undefined,
        riderName: order.riderName || undefined,
        deliveryAddress: order.deliveryAddress || "No delivery address provided",
        estimatedTime: order.estimatedDelivery || undefined,
        createdAt: order.createdAt,
        deliveryMethod: order.deliveryMethod || "",
        riderVehicle: [order.riderInfo?.vehicleType, order.riderInfo?.vehiclePlateNumber].filter(Boolean).join(" · ") || undefined,
      }));
    },
    enabled: !!user && user.role === "seller",
  });

  const getStatusColor = (status: string) => {
    const normalized = String(status || "").toLowerCase().trim();
    switch (normalized) {
      case "pending":
      case "created":
      case "confirmed":
        return "text-yellow-700 dark:text-yellow-400";
      case "processing":
      case "ready":
      case "searching_rider":
        return "text-indigo-700 dark:text-indigo-400";
      case "assigned":
        return "text-blue-700 dark:text-blue-400";
      case "rider_arrived":
        return "text-cyan-700 dark:text-cyan-400";
      case "picked_up":
        return "text-purple-700 dark:text-purple-400";
      case "in_transit":
      case "en_route":
        return "text-orange-700 dark:text-orange-400";
      case "delivered":
      case "completed":
        return "text-green-700 dark:text-green-400";
      default:
        return "text-gray-700 dark:text-gray-300";
    }
  };

  // ── Phone layout (approved design, 6 Dec 2026) ──
  if (isMobile) {
    const p = sellerPalette();
    const st = (x: Delivery) => String(x.status || "").toLowerCase().trim();
    const isDelivery = (x: Delivery) => String(x.deliveryMethod || "").toLowerCase() !== "pickup";
    const DONE = ["delivered", "completed"];
    const ON_WAY = ["searching_rider", "assigned", "rider_arrived", "picked_up", "in_transit", "en_route", "ready", "external_dispatch_arranged"];
    const onWay = deliveries.filter((x) => isDelivery(x) && ON_WAY.includes(st(x)));
    const done = deliveries.filter((x) => isDelivery(x) && DONE.includes(st(x)));
    const list = phoneTab === "done" ? done : onWay;
    const label = (s2: string) => ({ searching_rider: "Finding a rider", assigned: "Rider assigned", rider_arrived: "Rider at your shop", picked_up: "Picked up", in_transit: "On the way", en_route: "On the way", ready: "Ready", external_dispatch_arranged: "Delivery booked", delivered: "Delivered", completed: "Completed" } as Record<string, string>)[s2] || s2.replace(/_/g, " ");
    const tone = (s2: string): BadgeTone => (DONE.includes(s2) ? "ok" : s2 === "searching_rider" ? "act" : "info");
    return (
      <MobileSellerShell title="Deliveries" testId="m-seller-deliveries">
        <Pills items={[{ value: "way", label: "On the way", count: onWay.length }, { value: "done", label: "Delivered", count: done.length }]} value={phoneTab} onChange={setPhoneTab} />
        {isLoading ? <Spinner /> : list.length === 0 ? (
          <EmptyState icon={MI.truck} title={phoneTab === "done" ? "No delivered orders yet" : "Nothing on the way"} text="Deliveries for your paid orders show here." />
        ) : (
          <div style={{ padding: "4px 24px 0" }}>
            {list.map((x, i) => (
              <button key={x.id} type="button" onClick={() => navigate(`/seller/orders/${encodeURIComponent(x.id)}`)} data-testid={`m-delivery-${x.id}`}
                style={{ width: "100%", display: "flex", gap: 14, alignItems: "flex-start", padding: "14px 0", border: "none", borderBottom: i === list.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", fontFamily: "inherit", cursor: "pointer" }}>
                <Ico d={MI.truck} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#{displayOrderNumber(x)}</span>
                  <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 3 }}>To {x.deliveryAddress}</span>
                  <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{x.riderName ? `Rider: ${x.riderName}${x.riderVehicle ? ` · ${x.riderVehicle}` : ""}` : st(x) === "searching_rider" ? "Finding a rider" : ""}</span>
                  <span style={{ display: "block", marginTop: 6 }}><StatusBadge tone={tone(st(x))}>{label(st(x))}</StatusBadge></span>
                </span>
              </button>
            ))}
          </div>
        )}
        <div style={{ padding: "14px 24px 0", fontSize: 13, color: p.soft }}>Tap a delivery to open the order.</div>
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role="seller">
      <div className="p-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" data-testid="text-page-title">
            Deliveries
          </h1>
          <p className="text-muted-foreground">Track your order deliveries</p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : deliveries.length === 0 ? (
          <Card className="p-12">
            <div className="text-center">
              <Truck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No deliveries</h3>
              <p className="text-muted-foreground">Your deliveries will appear here</p>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4">
            {deliveries.map((delivery) => (
              <Card key={delivery.id} className="p-4" data-testid={`card-delivery-${delivery.id}`}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <Package className="h-5 w-5 text-muted-foreground" />
                      <p className="font-semibold">Order #{displayOrderNumber(delivery)}</p>
                      <Badge variant="outline" className={`border-transparent bg-transparent ${getStatusColor(delivery.status)}`}>
                        {delivery.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="flex items-start gap-2 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4 mt-0.5" />
                      <p>{delivery.deliveryAddress}</p>
                    </div>
                    {delivery.riderName && (
                      <p className="text-sm mt-2">
                        <span className="text-muted-foreground">Rider:</span> {delivery.riderName}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/track/${encodeURIComponent(delivery.id)}`)}
                    data-testid={`button-track-${delivery.id}`}
                  >
                    Track
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
