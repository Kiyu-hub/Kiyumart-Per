/**
 * What each person may see on an order receipt.
 *
 * Admins and super admins see everything. The seller of the order sees their own
 * payout and the commission, plus the buyer's name and phone (needed to deliver).
 * Everyone else (the buyer, the rider) sees the order, items and what they paid,
 * names only for the other people on the order, and no commission figures.
 * No one but staff sees the IDs of who changed each status.
 */
type Requester = { id: string; role: string };
type OrderLike = { buyerId?: string | null; sellerId?: string | null; riderId?: string | null; paymentStatus?: string | null };

const COMMISSION_KEYS = [
  "sellerPaidAmount",
  "platformCommissionAmount",
  "platformAmount",
  "commissionRate",
  "commissionStatus",
] as const;

const normRole = (role: string) => {
  const r = String(role || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  return r === "superadmin" ? "super_admin" : r;
};

export type ReceiptListScope = "buyer" | "seller_or_buyer" | "rider";

export const receiptListScopeFor = (role: string, personalOnly = false): ReceiptListScope => {
  if (personalOnly) return "buyer";
  switch (normRole(role)) {
    case "seller":
      return "seller_or_buyer";
    case "rider":
      return "rider";
    default:
      return "buyer";
  }
};

export const isReceiptStaff = (requester: Requester) => {
  const role = normRole(requester.role);
  return role === "admin" || role === "super_admin";
};

export const isPaidOrderReceipt = (paymentStatus?: string | null) =>
  ["paid", "completed", "success", "successful"].includes(String(paymentStatus || "").toLowerCase().trim());

/** True when this person is on the order (or staff). Sellers who buy are buyers too. */
export const canAccessOrderReceipt = (order: OrderLike, requester: Requester) => {
  if (isReceiptStaff(requester)) return true;
  const id = String(requester.id || "");
  if (!id) return false;
  return [order.buyerId, order.sellerId, order.riderId].some((x) => String(x || "") === id);
};

const nameOnly = (party: any) => (party ? { id: party.id ?? null, name: party.name ?? null, ...(party.storeName !== undefined ? { storeName: party.storeName } : {}) } : null);

export function receiptPayloadFor<T extends Record<string, any>>(payload: T, order: OrderLike, requester: Requester): T {
  if (!payload || typeof payload !== "object") return payload;
  if (isReceiptStaff(requester)) return payload;

  const id = String(requester.id || "");
  const isSellerOfOrder = String(order.sellerId || "") === id;
  const out: Record<string, any> = { ...payload };

  if (out.financial && typeof out.financial === "object") {
    const financial = { ...out.financial };
    if (!isSellerOfOrder) for (const k of COMMISSION_KEYS) delete financial[k];
    out.financial = financial;
  }

  if (out.parties && typeof out.parties === "object") {
    const { buyer, seller, rider } = out.parties as Record<string, any>;
    out.parties = {
      buyer: isSellerOfOrder && buyer ? { id: buyer.id ?? null, name: buyer.name ?? null, phone: buyer.phone ?? null } : String(buyer?.id || "") === id ? buyer : nameOnly(buyer),
      seller: isSellerOfOrder ? seller ?? null : nameOnly(seller),
      rider: nameOnly(rider),
    };
  }

  if (Array.isArray(out.statusTimeline)) {
    out.statusTimeline = out.statusTimeline.map((entry: any) => {
      if (!entry || typeof entry !== "object") return entry;
      const { changedBy: _hidden, ...rest } = entry;
      return rest;
    });
  }

  return out as T;
}
