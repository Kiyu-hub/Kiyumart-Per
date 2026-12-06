/**
 * Order status words for staff screens (admin, super admin). Same words as the
 * seller and buyer screens (see SellerOrders getSellerActionState), plus who
 * has to act next.
 */
export type StatusTone = "act" | "wait" | "info" | "ok" | "no";
export type WhoActs = "shop" | "admin" | "buyer" | "rider" | "none";

const PICKUP = new Set(["pickup", "store_pickup", "store pickup"]);

export function isPickupOrder(order: { deliveryMethod?: string | null }) {
  return PICKUP.has(String(order?.deliveryMethod || "").toLowerCase().trim());
}

export function isVipBusOrder(order: any) {
  return String(order?.externalDeliveryType || "").toLowerCase().trim() === "bus" || order?.externalDeliveryByBus === true;
}

export function staffOrderStatus(order: any, internalRiders: boolean): { label: string; tone: StatusTone; who: WhoActs; next: string } {
  const status = String(order?.status || "").toLowerCase().trim();
  const paid = ["paid", "completed"].includes(String(order?.paymentStatus || "").toLowerCase());
  const pickup = isPickupOrder(order);
  const station = pickup && !!String(order?.deliveryZoneId || "").trim();
  const bus = isVipBusOrder(order);
  const ext = !internalRiders && !pickup;
  const r = (label: string, tone: StatusTone, who: WhoActs, next: string) => ({ label, tone, who, next });

  if (status === "cancelled") return r("Cancelled", "no", "none", "No action needed");
  if (status === "disputed") return r("Disputed", "no", "admin", "Review the dispute");
  if (status === "completed") return r("Completed", "ok", "none", "Done");
  if (status === "delivered") return r("Delivered", "ok", "none", "Done");
  if (!paid && ["pending", "created", "unpaid"].includes(status)) return r("Awaiting payment", "wait", "buyer", "Buyer to pay");
  if (["pending", "created", "paid"].includes(status)) return r("New order", "act", "shop", "Shop to pack");
  if (["processing", "preparing", "confirmed"].includes(status)) return r("Packing", "act", "shop", "Shop to pack");
  if (status === "packaged") {
    if (station) return r("Packed", "info", "admin", "Admin to assign the pickup station");
    if (pickup) return r("Packed", "info", "buyer", "Buyer to collect at the shop");
    return r("Packed", "info", "shop", "Shop to mark it ready");
  }
  if (status === "ready") {
    if (pickup) return r("Ready to collect", "info", "buyer", station ? "Buyer to collect at the station" : "Buyer to collect at the shop");
    if (ext) return r("Ready for delivery", "info", "shop", bus ? "Shop to book the VIP bus" : "Shop to book a Yango or Bolt rider");
    return r("Ready for dispatch", "info", "admin", "Find a rider");
  }
  if (status === "searching_rider") return r("Finding a rider", "info", "admin", "Assign a rider");
  if (status === "assigned") return r("Rider assigned", "info", "rider", "Rider to collect");
  if (status === "rider_arrived") return r("Rider at the shop", "info", "shop", "Shop to hand over");
  if (status === "external_dispatch_arranged") return r(bus ? "Bus booked" : "Delivery arranged", "info", "shop", bus ? "Shop to mark the bus has left" : "Shop to mark the rider has the parcel");
  if (["picked_up", "in_transit", "en_route", "arrived"].includes(status)) return r("On the way", "ok", "none", "On its way to the buyer");
  return r("Order placed", "info", "none", "Review the order");
}

export const WHO_LABEL: Record<WhoActs, string> = {
  shop: "Shop to act", admin: "Admin to act", buyer: "Buyer", rider: "Rider", none: "",
};
