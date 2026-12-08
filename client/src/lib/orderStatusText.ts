/**
 * Order status words for staff screens (admin, super admin). Same words as the
 * seller and buyer screens (shared/orderSteps.ts), plus who
 * has to act next.
 */
export type StatusTone = "act" | "wait" | "info" | "ok" | "no";
export type WhoActs = "shop" | "admin" | "buyer" | "rider" | "none";

import { orderFlow, stepIndex, stepLabel, isShopPickup, STEP_NAMES } from "@shared/orderSteps";

const PICKUP = new Set(["pickup", "store_pickup", "store pickup"]);

export function isPickupOrder(order: { deliveryMethod?: string | null }) {
  return PICKUP.has(String(order?.deliveryMethod || "").toLowerCase().trim());
}

export function isVipBusOrder(order: any) {
  return String(order?.externalDeliveryType || "").toLowerCase().trim() === "bus" || order?.externalDeliveryByBus === true;
}

export function staffOrderStatus(order: any, internalRiders: boolean): { label: string; tone: StatusTone; who: WhoActs; next: string } {
  // Same step names as the seller and buyer screens (shared/orderSteps.ts).
  const status = String(order?.status || "").toLowerCase().trim();
  const flow = orderFlow(order, internalRiders);
  const i = stepIndex(order, flow);
  const label = stepLabel(order, internalRiders);
  const last = STEP_NAMES[flow].length - 1;
  const r = (tone: StatusTone, who: WhoActs, next: string) => ({ label, tone, who, next });
  if (status === "disputed") return r("no", "admin", "Look into the problem");
  if (i === -1) return r("no", "none", "Nothing to do");
  if (i === -2) return r("wait", "buyer", "Waiting for the buyer to pay");
  if (i === last) return r("ok", "none", "Done");
  if (i <= 1) return r("act", "shop", i === 0 ? "Shop to start processing" : "Shop is processing");
  if (flow === "pickup") {
    if (i === 2) return r("info", "admin", "Choose the pickup point and mark it ready");
    return r("info", "buyer", isShopPickup(order) ? "Buyer to collect at the shop" : "Buyer to collect at the pickup point");
  }
  if (flow === "rider") {
    if (status === "ready" || status === "searching_rider") return r("info", "admin", "Find a rider");
    if (status === "assigned") return r("info", "rider", "Rider to collect");
    if (status === "rider_arrived") return r("info", "shop", "Shop to hand over");
    return r("ok", "rider", "Rider is delivering");
  }
  const bus = flow === "bus";
  if (i === 2) return r("act", "shop", bus ? "Shop to book the bus" : "Shop to book a Yango or Bolt rider");
  if (i === 3) return r("act", "shop", bus ? "Shop to put the parcel on the bus" : "Shop to hand the parcel to the rider");
  return r("ok", "shop", "Shop or buyer to confirm it arrived");
}

export const WHO_LABEL: Record<WhoActs, string> = {
  shop: "Shop to act", admin: "Admin to act", buyer: "Buyer", rider: "Rider", none: "",
};
