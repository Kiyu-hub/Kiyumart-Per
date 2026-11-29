/**
 * Buyer contact details a seller may see (owner decision, 28 Nov 2026).
 *
 * Buyers and sellers do not chat. A seller needs the buyer's phone only to
 * arrange delivery or collection of a PAID order, so it is shown from payment
 * until the order is finished, and never the buyer's email.
 */
const CLOSED_STATUSES = new Set(["completed", "delivered", "cancelled", "refunded", "disputed", "failed"]);

export function sellerMaySeeBuyerPhone(order: { paymentStatus?: string | null; status?: string | null }) {
  // Orders store a successful payment as "completed" (some older rows "paid").
  const paid = ["completed", "paid"].includes(String(order?.paymentStatus || "").toLowerCase());
  const status = String(order?.status || "").toLowerCase().trim();
  return paid && !CLOSED_STATUSES.has(status);
}

/** Returns the order with buyer contact limited for a seller viewer. */
export function limitBuyerContactForSeller<T extends Record<string, any>>(order: T): T {
  const allowPhone = sellerMaySeeBuyerPhone(order);
  const next: Record<string, any> = { ...order };
  if (!allowPhone) next.deliveryPhone = null;
  if (next.buyer && typeof next.buyer === "object") {
    next.buyer = { ...next.buyer, email: null, phone: allowPhone ? next.buyer.phone ?? null : null };
  }
  if (next.customerInfo && typeof next.customerInfo === "object") {
    next.customerInfo = { ...next.customerInfo, email: null, phone: allowPhone ? next.customerInfo.phone ?? null : null };
  }
  return next as T;
}
