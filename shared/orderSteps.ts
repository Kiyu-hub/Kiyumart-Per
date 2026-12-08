/**
 * One set of order steps, in plain words, for every screen (approved by the
 * owner, 6 Dec 2026). Sellers, buyers and admins see the SAME step names in
 * the SAME order; only the short line under the name changes ("what you do"
 * for the seller, "what's happening" for the buyer).
 *
 * Flows
 *   bus     VIP bus to other regions (the shop books it)            6 steps
 *   courier Yango / Bolt rider in Accra (the shop books it)         6 steps
 *   rider   KiyuMart's own riders (only when in-app delivery is on) 5 steps
 *   pickup  Collect at the shop or at a pickup point                5 steps
 */

export type OrderFlow = "bus" | "courier" | "rider" | "pickup";
export type StepTone = "act" | "wait" | "info" | "ok" | "no";

export interface FlowOrder {
  status?: string | null;
  paymentStatus?: string | null;
  deliveryMethod?: string | null;
  deliveryZoneId?: string | null;
  externalDeliveryType?: string | null;
  externalDeliveryByBus?: boolean | null;
  deliveryType?: string | null;
}

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();

export function isPickupFlow(o: FlowOrder): boolean {
  return ["pickup", "store_pickup"].includes(lower(o.deliveryMethod));
}
export function isShopPickup(o: FlowOrder): boolean {
  return isPickupFlow(o) && !lower(o.deliveryZoneId);
}
export function isBusFlow(o: FlowOrder): boolean {
  if (o.externalDeliveryByBus) return true;
  const t = lower(o.externalDeliveryType || o.deliveryType);
  return lower(o.deliveryMethod) === "bus" || t === "bus" || t === "vip bus" || t === "vip_bus";
}

/** Which flow an order follows. `internalRiders` = in-app delivery switched on. */
export function orderFlow(o: FlowOrder, internalRiders: boolean): OrderFlow {
  if (isPickupFlow(o)) return "pickup";
  if (internalRiders) return "rider";
  return isBusFlow(o) ? "bus" : "courier";
}

export const STEP_NAMES: Record<OrderFlow, string[]> = {
  bus: ["Order placed", "Processing", "Packed", "Bus booked", "On the bus", "Collected"],
  courier: ["Order placed", "Processing", "Packed", "Rider booked", "On the way", "Delivered"],
  rider: ["Order placed", "Processing", "Finding a rider", "On the way", "Delivered"],
  pickup: ["Order placed", "Processing", "Packed", "Ready to collect", "Collected"],
};

export const isPaymentSettled = (o: FlowOrder) =>
  ["paid", "completed", "success", "successful"].includes(lower(o.paymentStatus));

export function orderPaymentNotice(o: FlowOrder): { label: string; message: string } | null {
  const paymentStatus = lower(o.paymentStatus);
  if (!paymentStatus) {
    return ["pending", "created", "unpaid"].includes(lower(o.status))
      ? { label: "Payment required", message: "Complete payment before the shop can start preparing this order." }
      : null;
  }
  if (isPaymentSettled(o)) return null;
  if (paymentStatus === "refunded") return { label: "Refunded", message: "This payment was refunded." };
  if (paymentStatus === "failed") {
    return { label: "Payment failed", message: "Try the payment again to continue this order." };
  }
  if (paymentStatus === "processing") {
    return { label: "Payment processing", message: "We're waiting for payment confirmation." };
  }
  return {
    label: "Payment required",
    message: "Complete payment before the shop can start preparing this order.",
  };
}

/** Index into STEP_NAMES[flow]. -1 = cancelled/disputed, -2 = waiting for payment. */
export function stepIndex(o: FlowOrder, flow: OrderFlow): number {
  const s = lower(o.status);
  if (s === "cancelled" || s === "disputed" || s === "refunded") return -1;
  const paymentStatus = lower(o.paymentStatus);
  if ((paymentStatus && paymentStatus !== "refunded" && !isPaymentSettled(o)) ||
      (!paymentStatus && ["pending", "created", "unpaid"].includes(s))) return -2;
  const last = STEP_NAMES[flow].length - 1;
  if (s === "delivered" || s === "completed") return last;
  if (["processing", "preparing", "confirmed"].includes(s)) return 1;

  if (flow === "pickup") {
    if (s === "packaged") return isShopPickup(o) ? 3 : 2;
    if (s === "ready" || s === "ready_for_pickup") return 3;
    if (["processing", "preparing", "confirmed"].includes(s)) return 1;
    return 0;
  }
  if (flow === "rider") {
    if (["ready", "packaged", "searching_rider", "assigned", "assigned_to_rider", "rider_arrived"].includes(s)) return 2;
    if (["picked_up", "in_transit", "en_route", "arrived", "out_for_delivery", "delivering"].includes(s)) return 3;
    return 0;
  }
  // bus / courier
  if (["packaged", "ready"].includes(s)) return 2;
  if (["processing", "confirmed", "preparing"].includes(s)) return 1;
  if (s === "external_dispatch_arranged") return 3;
  if (["picked_up", "in_transit", "en_route", "arrived", "out_for_delivery", "delivering"].includes(s)) return 4;
  return 0;
}

/** Short line under each step on the buyer's tracking page. */
export function buyerStepLines(flow: OrderFlow, o: FlowOrder = {}): string[] {
  switch (flow) {
    case "bus": return [
      "The shop has your order",
      "The shop is processing your order",
      "The shop is booking your bus",
      "The shop will call you with the bus details",
      "Your parcel is on its way to your town",
      "Enjoy your order",
    ];
    case "courier": return [
      "The shop has your order",
      "The shop is processing your order",
      "The shop is booking a rider",
      "A rider is coming for your parcel",
      "On the way to you",
      "Enjoy your order",
    ];
    case "rider": return [
      "The shop has your order",
      "The shop is processing your order",
      "We're finding a rider for you",
      "Your rider is on the way",
      "Enjoy your order",
    ];
    default: return [
      "The shop has your order",
      "The shop is processing your order",
      isShopPickup(o) ? "Almost ready to collect" : "On its way to your pickup point",
      isShopPickup(o) ? "Come to the shop and show your code" : "Go to the pickup point and show your code",
      "Enjoy your order",
    ];
  }
}

export interface SellerStep {
  /** Step name — the same word the buyer sees. */
  label: string;
  /** What the seller does now (or why there's nothing to do). */
  hint: string;
  tone: StepTone;
  /** True when the seller has something to do. */
  action: boolean;
}

/** What the seller sees for an order: the step name plus what to do next. */
export function sellerStep(o: FlowOrder, internalRiders: boolean): SellerStep {
  const s = lower(o.status);
  const flow = orderFlow(o, internalRiders);
  const i = stepIndex(o, flow);
  const name = STEP_NAMES[flow];
  const st = (label: string, hint: string, tone: StepTone, action = false): SellerStep => ({ label, hint, tone, action });

  if (s === "disputed") return st("Problem reported", "Our team is looking into this order", "no");
  if (i === -1) return st("Cancelled", "This order was cancelled. Nothing to do.", "no");
  if (i === -2) return st("Waiting for payment", "Don't pack yet. The buyer hasn't paid.", "wait");
  if (i === 0) return st(name[0], "New order. Start packing it.", "act", true);
  if (i === 1) return st(name[1], "Tick each item as you pack it, then tap Done packing", "act", true);

  if (flow === "pickup") {
    if (i === 2) return st(name[2], "We're sending it to the pickup point. Nothing to do.", "info");
    if (i === 3) return isShopPickup(o)
      ? st(name[3], "Ready for the buyer to collect. Nothing to do.", "info")
      : st(name[3], "It's at the pickup point. Nothing to do.", "info");
    return st(name[4], "The buyer has it. Nothing to do.", "ok");
  }
  if (flow === "rider") {
    if (i === 2) {
      if (s === "ready") return st("Packed", "Tap Find a rider", "act", true);
      if (s === "rider_arrived") return st("Rider is here", "Rider handoff is in progress. Nothing to do.", "info");
      if (s === "assigned") return st("Rider coming", "A rider is coming to your shop", "info");
      return st(name[2], "We're finding a rider. Nothing to do.", "info");
    }
    if (i === 3) return st(name[3], "The rider has the parcel. Nothing to do.", "ok");
    return st(name[4], "The buyer has it. Nothing to do.", "ok");
  }
  const bus = flow === "bus";
  if (i === 2) return st(name[2], bus ? "Book the bus now, then tap I've booked the bus" : "Book a Yango or Bolt rider now, then tap I've booked a rider", "act", true);
  if (i === 3) return st(name[3], bus ? "Parcel is on the bus. Waiting for completion." : "Parcel is with the rider. Waiting for completion.", "info");
  if (i === 4) return st(name[4], "Waiting for buyer confirmation. Nothing more to do.", "info");
  return st(name[5], "The buyer has it. Nothing to do.", "ok");
}

/** One-word status for lists (buyer and admin): the current step name. */
export function stepLabel(o: FlowOrder, internalRiders: boolean): string {
  const s = lower(o.status);
  if (s === "disputed") return "Problem reported";
  const flow = orderFlow(o, internalRiders);
  const i = stepIndex(o, flow);
  if (i === -1) return "Cancelled";
  const paymentNotice = orderPaymentNotice(o);
  if (paymentNotice) return paymentNotice.label;
  if (i === -2) return "Waiting for payment";
  return STEP_NAMES[flow][i];
}

export function stepTone(o: FlowOrder, internalRiders: boolean): StepTone {
  const flow = orderFlow(o, internalRiders);
  const i = stepIndex(o, flow);
  if (i === -1) return "no";
  if (i === -2 || i === 0) return "wait";
  if (i === STEP_NAMES[flow].length - 1) return "ok";
  return "act";
}

/** Order number as shown everywhere (same rule as client/src/lib/orderNumber.ts). */
export function orderNo(order: { orderNumber?: string | null; id?: string | null }): string {
  const raw = String(order?.orderNumber || "").replace(/^#/, "").trim().toUpperCase();
  const idToken = String(order?.id || "").replace(/-/g, "").slice(0, 4).toUpperCase() || "XXXX";
  const m = raw.match(/^ORD-(\d{10,17})(?:-([A-Z0-9]+))?$/);
  if (m) return `ORD-${m[1]}-${(m[2] || idToken).replace(/[^A-Z0-9]/g, "").slice(0, 4) || idToken}`;
  return raw || `ORD-${String(order?.id || "").replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

/**
 * Friendly notice for an order update, written for the person reading it.
 * Title = the step name everyone sees; message = one plain sentence.
 */
export function orderUpdateNotice(
  order: FlowOrder & { orderNumber?: string | null; id?: string | null },
  audience: "buyer" | "seller" | "rider",
  internalRiders: boolean,
): { title: string; message: string } {
  const no = orderNo(order);
  const flow = orderFlow(order, internalRiders);
  const i = stepIndex(order, flow);
  const s = lower(order.status);
  if (s === "disputed") return { title: "Problem reported", message: `We're looking into order ${no}. Our team will contact you.` };
  if (i === -1) return { title: "Order cancelled", message: audience === "buyer" ? `Order ${no} was cancelled. If you paid, our team will help with your refund.` : `Order ${no} was cancelled. You don't need to do anything.` };
  const paymentNotice = orderPaymentNotice(order);
  if (paymentNotice) return { title: paymentNotice.label, message: `Order ${no}. ${paymentNotice.message}` };
  if (audience === "rider") return { title: "Order update", message: `Order ${no}: ${stepLabel(order, internalRiders)}.` };
  if (audience === "seller") {
    const step = sellerStep(order, internalRiders);
    return { title: step.label, message: `Order ${no}. ${step.hint.replace(/\.?$/, ".")}` };
  }
  const name = i >= 0 ? STEP_NAMES[flow][i] : "Payment required";
  const line = i >= 0 ? buyerStepLines(flow, order)[i] : "Complete your payment so the shop can start processing";
  return { title: name, message: `Order ${no}. ${line.replace(/\.?$/, ".")}` };
}
