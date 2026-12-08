import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Clock, Package, Truck, CheckCircle2, XCircle, AlertTriangle, MapPin } from "lucide-react";

interface OrderStatusBadgeProps {
  status: string;
  deliveryMethod?: string;
  className?: string;
  /** Plain-word step name from shared/orderSteps.ts; overrides the old label. */
  label?: string;
}

const normalizeStatus = (status?: string) => {
  const s = (status || "").toLowerCase().trim();
  if (s === "created") return "pending";
  if (s === "packaged") return "packaged";
  if (s === "ready" || s === "confirmed") return "processing";
  if (s === "external_dispatch_arranged") return "processing";
  if (s === "searching_rider" || s === "assigned" || s === "rider_arrived") return "processing";
  if (s === "picked_up" || s === "in_transit" || s === "en_route") return "en_route";
  if (s === "completed") return "completed";
  return s || "pending";
};

const isPickupMethod = (value?: string) => {
  const method = (value || "").toLowerCase().trim();
  return method === "pickup" || method === "store_pickup" || method === "store pickup";
};

const normalizeForPickup = (status?: string) => {
  const raw = (status || "").toLowerCase().trim();
  if (raw === "created") return "pending";
  if (raw === "packaged") return "packaged";
  if (raw === "ready" || raw === "ready_for_pickup") return "ready_for_pickup";
  if (["pending"].includes(raw)) return "pending";
  if (["searching_rider", "confirmed", "processing", "assigned", "rider_arrived"].includes(raw)) {
    return "processing";
  }
  if (["picked_up", "in_transit", "en_route"].includes(raw)) return "ready_for_pickup";
  if (raw === "completed" || raw === "delivered") return "completed";
  return normalizeStatus(raw);
};

const statusConfig = {
  pending: {
    label: "Order placed",
    icon: Clock,
    variant: "secondary" as const,
    className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  },
  processing: {
    label: "Preparing Delivery",
    icon: Package,
    variant: "secondary" as const,
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  },
  packaged: {
    label: "Packaged",
    icon: Package,
    variant: "secondary" as const,
    className: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  },
  en_route: {
    label: "On the Way",
    icon: Truck,
    variant: "secondary" as const,
    className: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  },
  delivered: {
    label: "Delivered",
    icon: CheckCircle2,
    variant: "secondary" as const,
    className: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2,
    variant: "secondary" as const,
    className: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  },
  cancelled: {
    label: "Cancelled",
    icon: XCircle,
    variant: "destructive" as const,
    className: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  },
  disputed: {
    label: "Disputed",
    icon: AlertTriangle,
    variant: "secondary" as const,
    className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  },
  ready_for_pickup: {
    label: "Ready for Pickup",
    icon: MapPin,
    variant: "secondary" as const,
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
  },
};

export default function OrderStatusBadge({ status, deliveryMethod, className, label: labelOverride }: OrderStatusBadgeProps) {
  const isPickup = isPickupMethod(deliveryMethod);
  const normalizedStatus = isPickup ? normalizeForPickup(status) : normalizeStatus(status);
  const config = statusConfig[normalizedStatus as keyof typeof statusConfig] || statusConfig.pending;
  const Icon = config.icon;

  const label = labelOverride ||
    (isPickup && normalizedStatus === "processing"
      ? "Preparing Order"
      : isPickup && normalizedStatus === "packaged"
        ? "Packaged"
      : isPickup && normalizedStatus === "completed"
        ? "Completed"
      : config.label);
  const isPaymentStatus = ["Payment required", "Payment processing", "Payment failed"].includes(label);
  const paymentTextColor = label === "Payment failed"
    ? "text-destructive"
    : "text-amber-700 dark:text-amber-400";

  return (
    <Badge
      variant={config.variant}
      className={cn(
        "gap-1.5 px-3 py-1",
        isPaymentStatus ? "border-transparent bg-transparent" : config.className,
        isPaymentStatus && paymentTextColor,
        className,
      )}
      data-testid={`badge-${normalizedStatus}`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </Badge>
  );
}
