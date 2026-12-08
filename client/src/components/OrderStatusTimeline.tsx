import { Check, Clock, Package, Truck, CheckCircle2, XCircle, AlertTriangle, MapPin, CreditCard } from "lucide-react";
import { cn } from "@/lib/utils";
import { orderFlow, orderPaymentNotice, stepIndex, STEP_NAMES, buyerStepLines, type FlowOrder } from "@shared/orderSteps";

interface OrderStatusTimelineProps {
  /** When given, the timeline shows the shared plain-word steps (same as the seller sees). */
  order?: FlowOrder;
  internalRiders?: boolean;
  currentStatus: string;
  deliveryMethod?: string;
  busDeliveryWorkflow?: {
    stage?: string | null;
    proofSubmitted?: boolean;
  } | null;
  createdAt?: string;
  updatedAt?: string;
  deliveredAt?: string;
  className?: string;
}

const normalizeStatus = (status?: string) => {
  const s = (status || "").toLowerCase().trim();
  if (s === "created") return "pending";
  if (s === "packaged") return "packaged";
  if (s === "ready_for_pickup") return "ready";
  if (s === "assigned_to_rider") return "assigned";
  if (s === "out_for_delivery" || s === "delivering") return "en_route";
  if (s === "external_dispatch_arranged") return "processing";
  return s || "pending";
};

const normalizeBusStage = (value?: string | null) => String(value || "").trim().toUpperCase();
const isPickupMethod = (value?: string) => {
  const method = (value || "").toLowerCase().trim();
  return method === "pickup" || method === "store_pickup" || method === "store pickup";
};

const toCustomerTimelineStatus = (status?: string, deliveryMethod?: string, busStage?: string | null) => {
  const s = normalizeStatus(status);
  const isPickup = isPickupMethod(deliveryMethod);
  const isBus = (deliveryMethod || "").toLowerCase().trim() === "bus";
  if (s === "cancelled" || s === "disputed") return s;
  if (["pending"].includes(s)) return "pending";
  if (isBus) {
    const stage = normalizeBusStage(busStage);
    if (stage === "COMPLETED") return "delivered";
    if (stage === "IN_TRANSIT_BUS" || stage === "AWAITING_CONFIRMATION") return "en_route";
    if (stage === "READY" || stage === "ASSIGNED" || stage === "AT_BUS_STATION") return "processing";
    if (["searching_rider", "confirmed", "packaged", "ready", "processing", "assigned", "rider_arrived"].includes(s)) return "processing";
    if (["picked_up", "in_transit", "en_route", "delivered"].includes(s)) return "en_route";
    if (["completed"].includes(s)) return "delivered";
    return "pending";
  }
  if (isPickup) {
    if (s === "packaged") return "packaged";
    if (["searching_rider", "confirmed", "processing", "assigned", "rider_arrived"].includes(s)) return "processing";
    if (s === "ready") return "ready_for_pickup";
    if (["picked_up", "in_transit", "en_route"].includes(s)) return "ready_for_pickup";
    if (["delivered", "completed"].includes(s)) return "completed";
    return "pending";
  }
  if (["searching_rider", "confirmed", "packaged", "ready", "processing", "assigned", "rider_arrived"].includes(s)) return "processing";
  if (["picked_up", "in_transit", "en_route"].includes(s)) return "en_route";
  if (["delivered", "completed"].includes(s)) return "delivered";
  return "pending";
};

const deliveryStatusSteps = [
  { key: "pending", label: "Order Placed", icon: Clock },
  { key: "processing", label: "Preparing Delivery", icon: Package },
  { key: "en_route", label: "On the Way", icon: Truck },
  { key: "delivered", label: "Delivered", icon: CheckCircle2 },
];

const pickupStatusSteps = [
  { key: "pending", label: "Order Placed", icon: Clock },
  { key: "processing", label: "Processing", icon: Package },
  { key: "packaged", label: "Packaged", icon: Package },
  { key: "ready_for_pickup", label: "Ready for Pickup", icon: MapPin },
  { key: "completed", label: "Completed", icon: CheckCircle2 },
];

const deliveryStatusOrder = ["pending", "processing", "en_route", "delivered"];
const pickupStatusOrder = ["pending", "processing", "packaged", "ready_for_pickup", "completed"];

function LegacyOrderStatusTimeline({ 
  currentStatus, 
  deliveryMethod,
  busDeliveryWorkflow,
  createdAt, 
  updatedAt,
  deliveredAt,
  className 
}: OrderStatusTimelineProps) {
  const isPickup = isPickupMethod(deliveryMethod);
  const isBus = (deliveryMethod || "").toLowerCase().trim() === "bus";
  const busStage = normalizeBusStage(busDeliveryWorkflow?.stage);
  const normalizedStatus = toCustomerTimelineStatus(currentStatus, deliveryMethod, busStage);
  const statusSteps = isPickup ? pickupStatusSteps : deliveryStatusSteps;
  const statusOrder = isPickup ? pickupStatusOrder : deliveryStatusOrder;
  // Handle cancelled and disputed separately
  const isCancelled = normalizedStatus === "cancelled";
  const isDisputed = normalizedStatus === "disputed";
  const currentIndex = statusOrder.indexOf(normalizedStatus);

  if (isCancelled) {
    return (
      <div className={cn("flex items-center gap-3 p-4 bg-destructive/10 rounded-lg border border-destructive/20", className)} data-testid="timeline-cancelled">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center">
          <XCircle className="h-5 w-5 text-destructive" />
        </div>
        <div>
          <p className="font-semibold text-destructive">Order Cancelled</p>
          <p className="text-sm text-muted-foreground">This order has been cancelled</p>
        </div>
      </div>
    );
  }

  if (isDisputed) {
    return (
      <div className={cn("flex items-center gap-3 p-4 bg-yellow-500/10 rounded-lg border border-yellow-500/20", className)} data-testid="timeline-disputed">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-yellow-500/20 flex items-center justify-center">
          <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-500" />
        </div>
        <div>
          <p className="font-semibold text-yellow-700 dark:text-yellow-500">Order Disputed</p>
          <p className="text-sm text-muted-foreground">This order is under review</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("py-4", className)} data-testid="timeline-normal">
      <div className="flex items-center justify-between">
        {statusSteps.map((step, index) => {
          const isCompleted = index <= currentIndex;
          const isCurrent = index === currentIndex;
          const Icon = step.icon;
          const isLast = index === statusSteps.length - 1;

          return (
            <div key={step.key} className="flex items-center flex-1" data-testid={`timeline-step-${step.key}`}>
              <div className="flex flex-col items-center relative">
                {/* Icon Circle */}
                <div
                  className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center transition-all",
                    isCompleted
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                  data-testid={`icon-${step.key}`}
                >
                  {isCompleted && !isCurrent ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </div>

                {/* Label */}
                <div className="mt-2 text-center">
                  <p
                    className={cn(
                      "text-xs font-medium",
                      isCompleted ? "text-foreground" : "text-muted-foreground"
                    )}
                    data-testid={`label-${step.key}`}
                  >
                    {step.label}
                  </p>
                  {isCurrent && (
                    <p className="text-xs text-primary mt-1" data-testid={`status-current-${step.key}`}>
                      Current
                    </p>
                  )}
                </div>
              </div>

              {/* Connecting Line */}
              {!isLast && (
                <div
                  className={cn(
                    "flex-1 h-0.5 mx-2 transition-all",
                    isCompleted ? "bg-primary" : "bg-muted"
                  )}
                  data-testid={`line-${step.key}`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Timestamp Information */}
      {["delivered", "completed"].includes(normalizedStatus) && deliveredAt && (
        <div className="mt-4 text-center" data-testid="delivery-timestamp">
          <p className="text-sm text-muted-foreground">
            {isPickup ? "Completed" : "Delivered"} on {new Date(deliveredAt).toLocaleDateString()} at{" "}
            {new Date(deliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      )}
      {isBus && busStage && (
        <div className="mt-3 text-center">
          <p className="text-xs text-muted-foreground">
            BUS Stage: <span className="font-medium text-foreground">{busStage}</span>
          </p>
        </div>
      )}
    </div>
  );
}


/** Buyer timeline from the shared steps: same names and order as the seller's screen. */
export function SharedOrderSteps({ order, internalRiders, className }: { order: FlowOrder; internalRiders: boolean; className?: string }) {
  const flow = orderFlow(order, internalRiders);
  const names = STEP_NAMES[flow];
  const lines = buyerStepLines(flow, order);
  const i = stepIndex(order, flow);
  const last = names.length - 1;
  if (i === -1) {
    return (
      <div className={cn("flex items-center gap-3 p-4 bg-destructive/10 rounded-lg border border-destructive/20", className)} data-testid="timeline-cancelled">
        <XCircle className="h-5 w-5 text-destructive" />
        <div>
          <p className="font-semibold text-destructive">{String(order.status).toLowerCase() === "disputed" ? "Problem reported" : "Order cancelled"}</p>
          <p className="text-sm text-muted-foreground">Contact support if you need help.</p>
        </div>
      </div>
    );
  }
  if (i === -2) {
    const notice = orderPaymentNotice(order);
    const paymentTextColor = notice?.label === "Payment failed"
      ? "text-destructive"
      : "text-amber-700 dark:text-amber-400";
    return (
      <div
        role="status"
        className={cn("flex items-start gap-3 rounded-lg border border-border p-4", className)}
        data-testid="timeline-payment-required"
      >
        <CreditCard className={cn("mt-0.5 h-5 w-5 shrink-0", paymentTextColor)} />
        <div>
          <p className={cn("font-semibold", paymentTextColor)}>{notice?.label || "Payment required"}</p>
          <p className="text-sm text-muted-foreground">{notice?.message || "Complete payment before the shop can start preparing this order."}</p>
        </div>
      </div>
    );
  }
  const current = Math.max(0, i);
  return (
    <ol className={cn("space-y-0", className)} data-testid="timeline-steps">
      {names.map((name, idx) => {
        const done = idx < current || (idx === current && current === last);
        const now = idx === current && current < last;
        return (
          <li key={name} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border-2",
                done ? "border-primary bg-primary text-primary-foreground" : now ? "border-primary" : "border-muted-foreground/30")}>
                {done ? <Check className="h-3.5 w-3.5" /> : now ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
              </span>
              {idx < last && <span className={cn("w-0.5 flex-1 min-h-6", done ? "bg-primary" : "bg-muted-foreground/20")} />}
            </div>
            <div className="pb-4">
              <p className={cn("text-sm", now ? "font-semibold" : done ? "font-medium" : "text-muted-foreground")}>{name}</p>
              <p className="text-xs text-muted-foreground">{lines[idx]}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderStatusTimeline(props: OrderStatusTimelineProps) {
  if (props.order) return <SharedOrderSteps order={props.order} internalRiders={!!props.internalRiders} className={props.className} />;
  return <LegacyOrderStatusTimeline {...props} />;
}
