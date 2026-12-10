const PAID_STATUSES = new Set(["paid", "completed", "success", "successful"]);
const DELIVERY_STATUSES = new Set(["en_route", "in_transit", "delivering", "out_for_delivery", "delivered"]);
const PICKUP_METHODS = new Set(["pickup", "store_pickup", "store pickup"]);
export const RECEIPT_CONFIRMATION_DELAY_MS = 60 * 60 * 1000;

export function canBuyerConfirmOrderReceived(
  order: {
    status?: string | null;
    paymentStatus?: string | null;
    deliveryMethod?: string | null;
    deliveredAt?: string | Date | null;
    updatedAt?: string | Date | null;
    createdAt?: string | Date | null;
  },
  now = Date.now(),
) {
  const status = String(order.status || "").toLowerCase().trim();
  const paymentStatus = String(order.paymentStatus || "").toLowerCase().trim();
  const deliveryMethod = String(order.deliveryMethod || "").toLowerCase().trim();
  if (!DELIVERY_STATUSES.has(status) || !PAID_STATUSES.has(paymentStatus) || PICKUP_METHODS.has(deliveryMethod)) {
    return false;
  }

  const dispatchAt = new Date(order.deliveredAt || order.updatedAt || order.createdAt || "").getTime();
  return Number.isFinite(dispatchAt) && now - dispatchAt >= RECEIPT_CONFIRMATION_DELAY_MS;
}
